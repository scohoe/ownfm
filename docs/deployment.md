---
title: "Deploy OwnFM"
description: "Run OwnFM with Docker Compose and configure it for production."
sidebar_label: "Deployment"
sidebar_position: 1
---

# OwnFM — Deployment guide

## Contents

- [Docker Compose (recommended)](#docker-compose-recommended)
- [Production checklist](#production-checklist)
- [Environment variables](#environment-variables)
- [Reverse proxy example (Caddy)](#reverse-proxy-example-caddy)
- [Updating](#updating)
- [Tear down](#tear-down)
- [Standalone (dev, no Docker)](#standalone-dev-no-docker)
- [CI](#ci)
- [Backups](#backups)

## Docker Compose (recommended)

```bash
git clone https://github.com/scohoe/ownfm.git
cd ownfm
cp .env.example .env
# Replace every placeholder password/secret before starting (use separate JWT/proxy/encryption keys).
docker compose up -d --build
```

The production container refuses unauthenticated open mode and default or
placeholder secrets. Generate `JWT_SECRET` and `BROADCAST_PROXY_SECRET` separately
with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Generate the credential key separately with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.

### Deploy a published release

The release workflow publishes AMD64/ARM64 images for the server, Icecast, and
Liquidsoap. The Icecast/Liquidsoap images include the required configuration and
supervisor, so a release deployment does not need a repository checkout or any
`engine/` files. Download the standalone Compose file and example environment
for the current release (`v0.1.1`):

```bash
curl -fLO https://github.com/scohoe/ownfm/releases/download/v0.1.1/docker-compose.release.yml
curl -fLo .env.example https://github.com/scohoe/ownfm/releases/download/v0.1.1/default.env.example
cp .env.example .env
# Replace every required secret in .env.
docker compose -f docker-compose.release.yml up -d
```

`OWNFM_VERSION` selects the release tag (default `0.1.1`). The three GHCR
packages are public for anonymous pulls. Icecast 2.4.4 and Liquidsoap 2.4.6 are
pinned by digest in the sidecar Dockerfiles.

:::note[Release availability]

`v0.1.0` was published on 2026-12-03 and `v0.1.1` on 2026-12-15, each with the
standalone Compose file and example environment attached. Pin an explicit
version: the `0.x` line intentionally does not publish a Docker `latest` tag.
See [Project status](./status.md#release-readiness) for the release state.

:::

Services:

- `server` — OwnFM API + web UI on port 4550.
- `icecast` — broadcast mounts on port 8000.
- `liquidsoap` — supervisor + Liquidsoap (restarts on `radio.liq` change).

Volumes: `ownfm_data` (SQLite) and `ownfm_playlists` (playlists + cache + liq config).
The server runs as the non-root `node` user and exposes a `/healthz` health check.
Icecast and Liquidsoap also have health checks; startup waits for Icecast readiness.

### Production checklist

- Set a strong `ADMIN_PASSWORD`; production rejects empty and placeholder values.
- Set a unique `JWT_SECRET` of at least 32 characters.
- Set a separate `BROADCAST_PROXY_SECRET` of at least 24 characters; fallback
  Liquidsoap URLs carry this capability, while unauthenticated proxy requests are rejected.
- Set `CREDENTIALS_ENCRYPTION_KEY` to canonical base64 encoding exactly 32 bytes.
  Media-server usernames, passwords, and tokens are encrypted with AES-256-GCM;
  existing plaintext rows migrate automatically on startup. Back up this key
  separately from the database—without it, stored credentials cannot be recovered.
- Keep `LOGIN_RATE_LIMIT_MAX_ATTEMPTS` (default 5) and
  `LOGIN_RATE_LIMIT_WINDOW_SEC` (default 900) at sensible values. Failed API and
  OpenSubsonic logins are limited per client IP and username; excess attempts
  receive HTTP 429 with `Retry-After`.
- Set `ICECAST_SOURCE_PASSWORD` and `ICECAST_ADMIN_PASSWORD` away from defaults.
  The source password is passed to both Icecast and Liquidsoap.
- Keep the API behind TLS; settings and user-management endpoints require an
  administrator token when authentication is enabled.
- Set `ICECAST_PUBLIC_URL` to the public URL clients will use (e.g.
  `https://radio.example.com`).
- Put a reverse proxy (Caddy/nginx/Traefik) in front for TLS; forward `/` to
  the server and `/` on port 8000 (or a path) to Icecast. Set `TRUST_PROXY=true`
  only when the server is reachable exclusively through that trusted proxy, so
  login throttling uses the real client address rather than the proxy address.
- Back up `ownfm_data` volume (SQLite) and `ownfm_playlists` (cached tracks can
  be regenerated).
- Keep media-server URLs reachable from the server (LAN IP or
  `host.docker.internal`), not `localhost`. Liquidsoap normally reads cached local
  files; remote fallback URLs use the OwnFM proxy, so Liquidsoap must also reach
  `SERVER_INTERNAL_URL`. Direct media-server access from Liquidsoap is needed
  only in no-cache mode.

The login limiter is process-local and resets on restart. The supplied Compose
stack runs one server process; multi-replica deployments need a shared rate-limit
store to enforce one global limit.

### Environment variables

See [.env.example](https://github.com/scohoe/ownfm/blob/main/.env.example) and the
[README configuration section](https://github.com/scohoe/ownfm#configuration).

### Reverse proxy example (Caddy)

```
radio.example.com {
  reverse_proxy localhost:4550
}
stream.example.com {
  reverse_proxy localhost:8000
}
```

Set `ICECAST_PUBLIC_URL=https://stream.example.com`.

### Updating

For a published release, set `OWNFM_VERSION` in `.env`, pull all three images,
and recreate the services:

```bash
docker compose -f docker-compose.release.yml pull
docker compose -f docker-compose.release.yml up -d --no-build
```

For a source checkout, use `git pull` followed by `docker compose up -d --build`.
Broadcast playlists refresh automatically; cached tracks are reused. Keep the same
`CREDENTIALS_ENCRYPTION_KEY` across upgrades; key rotation is not automatic, so
changing it requires re-entering connection credentials.

When upgrading from an older image that ran as root, the startup entrypoint
repairs `/data` and `/playlists` ownership automatically before dropping to the
unprivileged runtime user, so no manual migration is needed. If you override the
container user or entrypoint, you can run the migration manually instead:

```bash
docker compose run --rm --user root --entrypoint sh server -c "chown -R node:node /data /playlists"
```

### Tear down

```bash
# Source-checkout stack:
docker compose down          # keep data
docker compose down -v      # also remove volumes (destructive)

# Or, when using the standalone release file:
docker compose -f docker-compose.release.yml down
docker compose -f docker-compose.release.yml down -v
```

## Standalone (dev, no Docker)

Server:

```bash
cd server
npm install
npm run typecheck && npm test
npm run dev   # http://localhost:4550
```

Note: broadcast mode needs Liquidsoap/Icecast; in dev the server still writes
playlists but there is no engine. Personal mode works fully.

Web:

```bash
cd web
npm install
npm run typecheck && npm run build
npm run dev   # Vite dev server (proxies to API)
```

Android: open `android/` in Android Studio; `./gradlew assembleDebug`.

## CI

`.github/workflows/ci.yml` runs:

- Prettier formatting check
- repo and release-version consistency checks
- development and standalone release Compose validation
- server typecheck + tests
- web typecheck + build
- docs typecheck + build + generated-artifact check
- all three production image builds + server and full-stack smoke tests
- Android lint

## Backups

When using the standalone release file, add `-f docker-compose.release.yml` to
the Compose commands below.

- SQLite DB: create a consistent backup with the Node runtime already in the image,
  then copy it to the host:

  ```bash
  docker compose exec server rm -f /data/ownfm-backup.sqlite
  docker compose exec server node --input-type=module -e "import { DatabaseSync } from 'node:sqlite'; const db = new DatabaseSync(process.env.DATABASE_PATH); db.exec(\"VACUUM INTO '/data/ownfm-backup.sqlite'\"); db.close();"
  docker compose cp server:/data/ownfm-backup.sqlite ./ownfm-backup.sqlite
  docker compose exec server rm /data/ownfm-backup.sqlite
  ```

- Credential key: back up `CREDENTIALS_ENCRYPTION_KEY` separately in a secure
  password manager or secrets vault. A database backup alone cannot restore
  encrypted media credentials without it.
- Playlists/cache: optional; regenerated from the media server. Do not delete the
  cache while Liquidsoap is reading it unless broadcast is stopped first. Cache
  files are bounded per station, but obsolete individual tracks are not pruned
  automatically, so monitor disk usage over time.
