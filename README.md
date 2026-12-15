# 🔘OwnFM

**24/7 personal radio stations built from your own media server.**

OwnFM connects to your Navidrome/Subsonic, Jellyfin, or Plex server and turns your
music library into real radio stations you create — genre groupings, artists,
decades, custom mixes with weights — then runs them 24/7 in two modes:

- **Broadcast** — each station becomes a shared Icecast MP3 stream (like AzuraCast
  gives you). Everyone tuned in hears the same thing. Works in any web player, VLC,
  Sonos, hardware internet radios, and cars.
- **Personal** — an endless, non-repeating personal timeline per listener
  (like Plexamp radio), in OwnFM's built-in web player and the Android app
  (phone + Android TV). Android connected mode is available; standalone mode
  (direct media-server login with no OwnFM host) is in progress.

> Status: **0.1.1 public preview (published 2026-12-15; first preview 0.1.0
> shipped 2026-12-03)**.
> Broadcast and personal modes, the web player, and Android connected mode are
> available; Android standalone and remaining M7 features are in progress. See
> [docs/status.md](docs/status.md) for the current capability matrix and validation
> results, and [docs/plan.md](docs/plan.md) for the roadmap.

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick start (Docker)](#quick-start-docker)
- [Configuration](#configuration)
- [Usage walkthrough](#usage-walkthrough)
- [Repository layout](#repository-layout)
- [Development](#development)
- [Documentation](#documentation)
- [Testing](#testing)
- [API](#api)
- [Integrations (M5)](#integrations-m5)
- [Milestone status](#milestone-status)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Contributing](#contributing)
- [Support the project](#support-the-project)
- [License](#license)

## Features

- **Multi-backend connectors**: Subsonic/OpenSubsonic (Navidrome, etc.), Jellyfin,
  Plex (with plex.tv OAuth), Emby (planned).
- **User-created stations**: genre presets auto-built from library metadata, plus a
  web rules editor with flat include/exclude rules, top-level AND/OR, weights, and
  caps. The API also supports nested groups, which the web editor does not yet preserve.
- **Two playback modes**: shared broadcast (Icecast MP3) and server-backed personal
  queues. The main web Player is currently batch-limited; StationDetail loads more.
- **Built-in web player**: gradient station avatars, track artwork, create/edit wizard,
  now-playing, sample/pool tracks, and pool-health warnings. There is no play-history UI yet.
- **Android app** (phone + Android TV): basic connected mode provides server login,
  station browsing, single-stream playback, and Cast controls. Endless local/background
  playback and standalone mode are in progress.
- **OpenSubsonic subset** at `/rest/*` so stations show up in Feishin/Ultrasonic/Amperfy.
- **M3U export** for registering broadcasts in Plex/Jellyfin as internet radio.
- **Web UI extras**: reorderable/persisted station-detail sections, collapsible preset
  gallery with search/category filters, station-list search/filter/sort, resource &
  status monitor page, animated brand identity, GitHub link.
- **Android connected mode**: station browsing, single-stream personal/broadcast playback,
  and Google Cast scaffolding; endless queue/background parity remains open.
- **Resource monitoring**: `/api/metrics` (+ aliases) exposing uptime, CPU, memory,
  station/connection counts; web Resources page polls every 10s.
- **Pool-size guardrail**: warns and auto-caps no-repeat windows when a pool is too small.
- **No full-library duplication**: the scheduler reads live through connectors;
  broadcast mode keeps a bounded persistent cache of up to 200 tracks per station.
- **Reserved extension hooks**: dayparting, crossfade, top-of-hour idents, and
  AI/TTS are design/schema space only, off by default, and not shipped features.

## Architecture

```
   web UI ───┐                    ┌── Connectors: Subsonic | Jellyfin | Plex
 Android ────┼──▶ Station API ◀───┤      (normalized Track model)
 Plex/VLC/ ──┤    (auth, CRUD,    │
 Sonos/car ──┘     playback)      ├── Scheduler: rules → ordered stream,
                                  │   no-repeat, artist separation, weights
                                  └── Engine (docker only): Liquidsoap sidecar
                                      → Icecast sidecar → per-station MP3 URL
```

- **Backend**: TypeScript/Node (Fastify), SQLite. Docker Compose (app + Liquidsoap + Icecast).
- **Scheduler is dynamic**: reads live library through connectors.
- **Planned standalone app engine (Android)**: will reimplement the personal-mode
  scheduler in Kotlin (shared `StationRules` schema) and stream through Media3.
  This mode is in progress; no Liquidsoap is planned on device.
- **Surfaces for existing apps**: Icecast MP3 URLs (universal); OpenSubsonic subset;
  optional M3U tuner registration.

See [docs/architecture.md](docs/architecture.md) for the implemented runtime
architecture and [docs/schema.md](docs/schema.md) for the cross-platform data
contract. The original roadmap remains in [docs/plan.md](docs/plan.md).

## Quick start (Docker)

Prerequisites: Docker + Docker Compose v2, and a music server
(Navidrome/Subsonic, Jellyfin, or Plex) reachable from the Docker host.

```bash
git clone https://github.com/scohoe/ownfm.git
cd ownfm
cp .env.example .env
# Edit .env: replace the admin password, JWT/proxy/encryption keys, and Icecast passwords.
docker compose up -d --build
```

The production container refuses to start with open mode or default/placeholder
secrets. Generate `JWT_SECRET` and `BROADCAST_PROXY_SECRET` separately with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Generate the separate AES credential key with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
Back up `CREDENTIALS_ENCRYPTION_KEY`; losing it makes stored media credentials
unreadable. Existing plaintext credentials are migrated automatically on startup.

### Use a published image

The release workflow publishes three AMD64/ARM64 images: the OwnFM server,
Icecast, and Liquidsoap. Download the standalone Compose file and example
environment for the latest release (`v0.1.1`)—no repository checkout or
`engine/` files are needed:

```bash
curl -fLO https://github.com/scohoe/ownfm/releases/download/v0.1.1/docker-compose.release.yml
curl -fLo .env.example https://github.com/scohoe/ownfm/releases/download/v0.1.1/default.env.example
cp .env.example .env
# Edit .env and replace every required secret.
docker compose -f docker-compose.release.yml up -d
```

The sidecar images have their configuration and supervisor baked in. See the
[deployment guide](docs/deployment.md) for upgrades, backups, and reverse-proxy setup.

Services:

- OwnFM API + web UI: `http://<host>:4550`
- Icecast (broadcast mounts): `http://<host>:8000`
- Liquidsoap: internal broadcast supervisor (no host port)

Verify:

```bash
curl http://localhost:4550/healthz          # {"ok":true,"openMode":false,...}
curl -s http://localhost:8000/ | head       # Icecast status page
```

Open the web UI at `http://localhost:4550`.

> **Important:** the media-server base URL must be reachable from inside the
> OwnFM container. `http://localhost:...` refers to the container itself, not your
> host. Use the host's LAN IP or `http://host.docker.internal:<port>`.

### First run

1. **Connections → Add media server** (or "Connect with Plex" for Plex).
   - Subsonic/Navidrome: type `Subsonic`, base URL, username/password.
   - Jellyfin: type `Jellyfin`, base URL, username/password.
   - Plex: use the PIN flow or paste a token.
2. Click **Test**, then **Load library** to confirm genres/decades/playlists.
3. **Stations → + New station**: name it, pick a mode (Broadcast/Personal/Both),
   add include rules (genre, artist, decade, playlist, all, …) with weights.
4. Open the station page: pool size, broadcast stream URL, and personal player.

## Configuration

All configuration is via environment variables (see [.env.example](.env.example)):

| Variable                        | Default                    | Description                                                        |
| ------------------------------- | -------------------------- | ------------------------------------------------------------------ |
| `OWNFM_VERSION`                 | `0.1.1`                    | Published image version used by `docker-compose.release.yml`       |
| `SERVER_PORT`                   | `4550`                     | HTTP port for API + web UI                                         |
| `ADMIN_USER`                    | `admin`                    | Admin username                                                     |
| `ADMIN_PASSWORD`                | _(required in production)_ | Initial admin password; production rejects empty values            |
| `JWT_SECRET`                    | _(required in production)_ | JWT signing secret (at least 32 characters)                        |
| `BROADCAST_PROXY_SECRET`        | _(required in production)_ | Separate Liquidsoap proxy capability (at least 24 characters)      |
| `CREDENTIALS_ENCRYPTION_KEY`    | _(required in production)_ | Base64-encoded 32-byte AES key for stored media credentials        |
| `LOGIN_RATE_LIMIT_MAX_ATTEMPTS` | `5`                        | Failed logins per client IP + username before throttling           |
| `LOGIN_RATE_LIMIT_WINDOW_SEC`   | `900`                      | Login throttling window (seconds)                                  |
| `TRUST_PROXY`                   | `false`                    | Trust proxy forwarding headers; enable only behind a trusted proxy |
| `DATABASE_PATH`                 | `/data/ownfm.sqlite`       | SQLite database path                                               |
| `PLAYLIST_DIR`                  | `/playlists`               | Shared volume for playlists + Liquidsoap config                    |
| `ICECAST_PUBLIC_URL`            | `http://localhost:8000`    | Public Icecast URL (used in stream URLs)                           |
| `ICECAST_INTERNAL_URL`          | `http://icecast:8000`      | Internal Icecast URL (Liquidsoap → Icecast)                        |
| `SERVER_INTERNAL_URL`           | `http://server:4550`       | Internal server URL (proxy for Liquidsoap)                         |
| `ICECAST_SOURCE_PASSWORD`       | _(required)_               | Icecast source password shared with Liquidsoap                     |
| `ICECAST_ADMIN_PASSWORD`        | _(required in production)_ | Icecast admin password                                             |
| `PLAYLIST_REFRESH_MINUTES`      | `10`                       | Broadcast playlist refresh interval                                |
| `JWT_TTL_SEC`                   | `604800`                   | Token lifetime (seconds)                                           |

## Usage walkthrough

See [docs/testing-working-model.md](docs/testing-working-model.md) for a full
end-to-end verification guide (broadcast + personal modes against a real media server).

### Verify broadcast (shared timeline)

```bash
curl -s -o /tmp/a.mp3 --max-time 8 http://localhost:8000/rock-radio.mp3
curl -s -o /tmp/b.mp3 --max-time 8 http://localhost:8000/rock-radio.mp3
file /tmp/a.mp3 /tmp/b.mp3   # both non-empty audio/mpeg
```

Open the stream in VLC, a browser, Sonos, or a hardware internet radio — all
tune in to the same timeline. **Refresh playlist** regenerates the track list.

### Register broadcasts in existing apps

See [docs/m3u-tuner.md](docs/m3u-tuner.md):

- Jellyfin/Plex: add M3U tuner URL `http://<host>:4550/api/stations/<id>/m3u`.
- Subsonic apps: point at `http://<host>:4550` — broadcast stations appear under
  **Internet Radio**.

## Repository layout

| Path                         | Purpose                                                            | Milestone |
| ---------------------------- | ------------------------------------------------------------------ | --------- |
| `server/`                    | Backend: connectors, scheduler, API                                | M1+       |
| `engine/`                    | Liquidsoap + Icecast broadcast sidecars & glue                     | M2        |
| `web/`                       | Built-in web player UI (React/Vite)                                | M3        |
| `android/`                   | Kotlin app: phone + Android TV (connected; standalone in progress) | M6        |
| `docs/`                      | Documentation source (Markdown/MDX)                                | ongoing   |
| `docs-site/`                 | Docusaurus configuration and static docs build                     | ongoing   |
| `site/`                      | Landing page + generated documentation site                        | ongoing   |
| `docker-compose.yml`         | Local source-build stack                                           | M0        |
| `docker-compose.release.yml` | Standalone published-image deployment                              | release   |

## Application surfaces

### Web player (`web/`)

Pages: Login, Stations (list + search/filter/sort), Station new/edit (preset gallery
with real-time search, rule builder with AND/OR groups, weights, caps, live pool
preview), Station detail (reorderable/persisted sections, broadcast + personal
players, pool health, sample tracks, refresh), Player, Connections (setup + test +
library meta), Resources (status & resource monitor), and Settings (stream/player
options and user management). The main Player currently loads admin-only settings
and stops after its first 12-track personal batch.

### Android (`android/`)

- Connected mode (basic): server URL + login, station list, single-stream playback,
  Google Cast scaffolding, persisted prefs. Local ExoPlayer/background queues and
  endless personal playback are not wired yet.
- Standalone mode (in progress): direct media-server login, on-device scheduler,
  personal playback, TV/Leanback focus UI.

### Resource monitoring

- `GET /api/metrics` (and aliases) → uptime, CPU load, memory, station/connection counts.
- Web `/resources` page polls every 10s and shows per-station pool sizes.

## Development

### Root workspace

A root-level `package.json` declares this project as an npm workspace with
`server/` and `web/` as packages, plus shared tooling (Prettier) and repo-wide
scripts. Install everything once from the repo root:

```bash
npm install                 # installs server + web + shared tooling
npm run typecheck           # typecheck both workspaces
npm test                    # run all workspace tests
npm run build               # build both workspaces
npm run dev:server          # run the API in dev mode
npm run dev:web             # run the web UI in dev mode
```

You can still work per-package (`cd server && npm install`, etc.); the existing
`server/` and `web/` manifests remain valid on their own.

### Server

```bash
cd server
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest
npm run dev         # tsx watch src/index.ts
npm run build       # tsc
```

### Web

```bash
cd web
npm install
npm run typecheck
npm run build       # tsc -b && vite build
npm run dev         # vite
```

### Android

Open `android/` in Android Studio, or:

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

### Engine

See [engine/README.md](engine/README.md). Liquidsoap + Icecast run via Docker Compose.

### Full stack (Docker)

```bash
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
docker compose down          # keep data
docker compose down -v      # also remove volumes
```

### Documentation

The public docs are built with [Docusaurus](https://docusaurus.io/). Source files
live in `docs/`; the site app lives in `docs-site/`. The production build writes
directly to `site/docs/`, alongside the landing page.

```bash
npm run docs:install
npm run docs:dev       # preview at http://localhost:3000/docs/
npm run docs:build     # static output in site/docs/ + artifact check
npm run docs:check     # repeat the generated-artifact check
npm run docs:serve     # preview the production build
```

Set `DOCS_URL` to the production origin before the final build, then upload the
contents of `site/` to the web server root. The landing page is served at `/` and
the documentation at `/docs/`. Full instructions are in
[`docs-site/README.md`](docs-site/README.md). Maintainers cutting a release should
follow [docs/release-guide.md](docs/release-guide.md).

## Testing

- Server: `cd server && npm test` (connectors, scheduler, API, REST).
- Typecheck: `cd server && npm run typecheck` (clean).
- Web: `cd web && npm run typecheck && npm run build` (clean).
- Docker: validate both Compose files, then run
  `bash scripts/smoke-container.sh ownfm-server:dev` and
  `bash scripts/smoke-stack.sh docker-compose.yml local` after `docker compose build`.
- Release metadata: `npm run release:check`.
- Formatting: `npm run format:check`.
- CI: `.github/workflows/ci.yml` runs formatting, release metadata checks, server
  typecheck+tests, web typecheck+build, docs typecheck+build+artifact check, both Compose validations,
  all three image builds, server/full-stack smoke tests, and Android lint.

Connector tests use recorded fixtures (no live media server required). Scheduler
tests cover repeat windows, weights, and pool-size guardrails.

## API

Full reference: [docs/api.md](docs/api.md). Quick summary:

- Auth: `POST /api/auth/login`
- Connections: `GET/POST/PATCH/DELETE /api/connections`, `POST …/:id/test`,
  `GET …/:id/meta`
- Stations: `GET/POST/PATCH/DELETE /api/stations`, `POST …/:id/resolve`,
  `GET …/:id/personal`, `GET …/:id/stream`, `POST …/:id/broadcast/refresh`,
  `GET …/:id/m3u`, `POST /api/stations/preview`, `GET /api/stations/presets`,
  `POST /api/stations/from-preset`
- Proxy: `GET /api/proxy/stream?url=…`
- OpenSubsonic: `/rest/*` (`ping`, `getLicense`, `getInternetRadioStations`,
  `getPlaylists`, `getPlaylist`, …)

## Integrations (M5)

- **Subsonic/OpenSubsonic clients** (Feishin, Ultrasonic, Amperfy): point at
  `http://<host>:4550` with admin credentials; broadcast stations appear under
  **Internet Radio**.
- **Jellyfin**: Dashboard → Live TV → Tuner Devices → Add → M3U Tuner, paste
  `http://<host>:4550/api/stations/<id>/m3u`.
- **Plex**: Settings → Live TV & DVR → paste the same M3U URL.

## Milestone status

See [docs/status.md](docs/status.md) for the full project-status report, including
release readiness and the 2026-12-15 validation snapshot.

| Milestone                     | Status | Notes                                                        |
| ----------------------------- | ------ | ------------------------------------------------------------ |
| M0 Repo bootstrap             | ✅     |                                                              |
| M1 Backend core + Subsonic    | ✅     | Fastify + SQLite                                             |
| M2 Broadcast engine           | ✅     | Icecast + Liquidsoap; mksafe fix                             |
| M3 Web player UI              | ✅     | React/Vite SPA                                               |
| M4 Jellyfin + Plex connectors | ✅     |                                                              |
| M5 OpenSubsonic + M3U tuner   | ✅     |                                                              |
| M6 Android scaffold           | ✅     | builds green                                                 |
| M6b Android connected mode    | 🚧     | basic UI, single-stream playback, Cast; queue parity pending |
| M6b Android standalone mode   | ⏳     | direct media-server login + on-device scheduler (pending)    |
| M7 Emby/dayparting/ICY/idents | 🚧     | ICY now-playing shipped; Emby/dayparting/RDS/idents pending  |

## Troubleshooting

- **Empty pool / "Pool is empty"**: widen include rules or check the connection's
  **Load library**. Verify the media server is reachable from the container
  (`docker compose exec server wget -qO- <server-url>`).
- **Broadcast silence**: ensure the server can reach the media server and that
  Liquidsoap can read the shared cache. Remote fallback URLs use the OwnFM proxy,
  so Liquidsoap must also reach `SERVER_INTERNAL_URL`; direct media-server access
  from Liquidsoap is needed only in no-cache mode.
- **401 on /rest**: pass the configured `ADMIN_USER` and `ADMIN_PASSWORD` in the
  Subsonic client. Open mode is only available outside production.
- **Container won't start**: check `docker compose logs server`. Production requires
  non-placeholder `ADMIN_PASSWORD`, `JWT_SECRET`, `BROADCAST_PROXY_SECRET`, a valid
  `CREDENTIALS_ENCRYPTION_KEY`, and Icecast passwords.
- **Permission denied in `/data` or `/playlists` after upgrading an old
  root-run container**: migrate volume ownership once with
  `docker compose run --rm --user root --entrypoint sh server -c "chown -R node:node /data /playlists"`.
- **Icecast/Liquidsoap password mismatch**: both services receive
  `ICECAST_SOURCE_PASSWORD`; recreate them after changing it.
- **`localhost` inside container ≠ host**: use LAN IP / `host.docker.internal`.
- **Fastify 400 on empty bodies**: omit `Content-Type` when no body.
- **Web bundle caching**: hard-refresh after rebuild.

## FAQ

See [docs/faq.md](docs/faq.md) for common questions (setup, stations, clients,
Android). Highlights:

- **Pool is empty / no-repeat auto-capped** — widen rules; see
  [docs/station-rules.md](docs/station-rules.md).
- **Broadcast silence** — check server-to-media-server access, the shared cache,
  and Liquidsoap-to-server-proxy access; see
  [docs/testing-working-model.md](docs/testing-working-model.md).
- **401 on `/rest`** — use the configured admin credentials; production does not allow open mode.

## Contributing

Conventional Commits, PRs against `main` — see [CONTRIBUTING.md](CONTRIBUTING.md).
Contract rules for `StationRules`/`Track` schema changes: update
[docs/schema.md](docs/schema.md) and both platform implementations in the same PR.

## Support the project

OwnFM is free software (GPL-3.0) with no paid tier and no feature paywall. Donations
help cover hosting and development time for the remaining Android, Emby, and
dayparting work. Pick whichever platform you already use:

| Platform                                            | Good for                                   | Link                               |
| --------------------------------------------------- | ------------------------------------------ | ---------------------------------- |
| [Ko-fi](https://ko-fi.com/scohoe)                   | One-off tip, lowest friction               | `https://ko-fi.com/scohoe`         |
| [Buy Me a Coffee](https://buymeacoffee.com/scohoeo) | One-off tip or membership                  | `https://buymeacoffee.com/scohoeo` |
| [Liberapay](https://liberapay.com/scohoe/)          | Recurring support, nonprofit/FOSS-friendly | `https://liberapay.com/scohoe/`    |
| [Patreon](https://patreon.com/scohoe)               | Recurring support with tiers               | `https://patreon.com/scohoe`       |

Not a donor? [Report an issue](https://github.com/scohoe/ownfm/issues),
[contribute code](CONTRIBUTING.md), or star the repo — all of it helps.

The same links power the repository's **Sponsor** button via
[`.github/FUNDING.yml`](.github/FUNDING.yml) and appear on the
[landing page](site/index.html). Keep all three in sync when an account changes.

## Prior art we stand on / diverge from

- [AzuraCast](https://azuracast.com) — the engine pattern (Liquidsoap + Icecast)
  but file-based; OwnFM reads live from your media server instead.
- [Navidrome](https://navidrome.org) / OpenSubsonic — first-class connector.
- Plexamp / Octo / SUB/WAVE — UX targets for personal emulation and broadcast
  identity, each locked to one ecosystem. OwnFM spans them.

## License

OwnFM is free software licensed under the **GNU General Public License v3.0**
(see [LICENSE](LICENSE)). You are free to use, modify, and redistribute it under
the terms of that license.
