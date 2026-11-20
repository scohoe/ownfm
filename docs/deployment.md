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
cp .env.example .env   # edit values
docker compose up -d --build
```

Services:
- `server` — OwnFM API + web UI on port 4550.
- `icecast` — broadcast mounts on port 8000.
- `liquidsoap` — supervisor + Liquidsoap (restarts on `radio.liq` change).

Volumes: `ownfm_data` (SQLite), `ownfm_playlists` (playlists + cache + liq config),
`ownfm_icecast_logs`.

### Production checklist

- Set `ADMIN_PASSWORD` (non-empty) to leave open mode.
- Set a strong, unique `JWT_SECRET`.
- Set `ICECAST_SOURCE_PASSWORD` and `ICECAST_ADMIN_PASSWORD` away from defaults.
- Set `ICECAST_PUBLIC_URL` to the public URL clients will use (e.g.
  `https://radio.example.com`).
- Put a reverse proxy (Caddy/nginx/Traefik) in front for TLS; forward `/` to
  the server and `/` on port 8000 (or a path) to Icecast.
- Back up `ownfm_data` volume (SQLite) and `ownfm_playlists` (cached tracks can
  be regenerated).
- Keep media-server URLs reachable from the containers (LAN IP or
  `host.docker.internal`), not `localhost`.

### Environment variables

See [.env.example](../.env.example) and [README.md](../README.md) §Configuration.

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

```bash
git pull
docker compose up -d --build
```

Broadcast playlists refresh automatically; cached tracks are reused.

### Tear down

```bash
docker compose down          # keep data
docker compose down -v      # also remove volumes (destructive)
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
- repo checks (README, docs/plan.md present)
- `docker compose config -q`
- server typecheck + tests (if package.json present)
- web typecheck + build
- android lint

## Backups

- SQLite DB: `docker compose exec server sqlite3 /data/ownfm.sqlite ".backup /data/backup.sqlite"` then copy out, or stop and copy the volume.
- Playlists/cache: optional; regenerated from the media server.
