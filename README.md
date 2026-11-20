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
  (phone + Android TV), which also runs **standalone** — logging in directly to
  your media servers with no host server needed.

> Status: **in development** (M0–M6 landed; M7 + Android feature work in progress).
> See [docs/plan.md](docs/plan.md) for the roadmap and [docs/agent-handoff.md](docs/agent-handoff.md)
> for current state.

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick start (Docker)](#quick-start-docker)
- [Configuration](#configuration)
- [Usage walkthrough](#usage-walkthrough)
- [Repository layout](#repository-layout)
- [Development](#development)
- [Testing](#testing)
- [API](#api)
- [Integrations (M5)](#integrations-m5)
- [Milestone status](#milestone-status)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Multi-backend connectors**: Subsonic/OpenSubsonic (Navidrome, etc.), Jellyfin,
  Plex (with plex.tv OAuth), Emby (planned).
- **User-created stations**: genre presets auto-built from library metadata, plus a
  custom rules editor with AND/OR groups, weights, caps, and exclusions.
- **Two playback modes**: shared broadcast (Icecast MP3) and personal endless queues.
- **Built-in web player**: station tiles with artwork, create/edit wizard, now-playing,
  per-station history, pool-health warnings.
- **Android app** (phone + Android TV): connected mode (talks to your OwnFM server)
  and standalone mode (logs in directly to media servers, runs the scheduler on device).
- **OpenSubsonic subset** at `/rest/*` so stations show up in Feishin/Ultrasonic/Amperfy.
- **M3U export** for registering broadcasts in Plex/Jellyfin as internet radio.
- **Web UI extras**: reorderable/persisted station-detail sections, collapsible preset
  gallery with real-time search/filter/sort, resource & status monitor page, animated
  brand identity, GitHub link.
- **Android connected mode**: station browsing, personal/broadcast playback, Google Cast
  (Cast SDK) with expanded controls.
- **Resource monitoring**: `/api/metrics` (+ aliases) exposing uptime, CPU, memory,
  station/connection counts; web Resources page polls every 10s.
- **Pool-size guardrail**: warns and auto-caps no-repeat windows when a pool is too small.
- **No media copying**: scheduler reads live through connectors; new tracks appear immediately.
- **Top-of-hour idents / AI DJ**: reserved hooks, off by default (design for, don't build).

## Architecture

```
   web UI ───┐                    ┌── Connectors: Subsonic | Jellyfin | Plex | Emby
 Android ────┼──▶ Station API ◀───┤      (normalized Track model)
 Plex/VLC/ ──┤    (auth, CRUD,    │
 Sonos/car ──┘     playback)      ├── Scheduler: rules → ordered stream,
                                  │   no-repeat, artist separation, weights
                                  └── Engine (docker only): Liquidsoap sidecar
                                      → Icecast sidecar → per-station MP3 URL
```

- **Backend**: TypeScript/Node (Fastify), SQLite. Docker Compose (app + Liquidsoap + Icecast).
- **Scheduler is dynamic**: reads live library through connectors.
- **Standalone app engine (Android)**: reimplements the personal-mode scheduler in
  Kotlin (shared `StationRules` schema), decodes via Media3/ExoPlayer streaming
  directly from the media server. No Liquidsoap on device.
- **Surfaces for existing apps**: Icecast MP3 URLs (universal); OpenSubsonic subset;
  optional M3U tuner registration.

See [docs/plan.md](docs/plan.md) §3 for the full architecture and [docs/schema.md](docs/schema.md)
for the cross-platform data contract.

## Quick start (Docker)

Prerequisites: Docker + Docker Compose (verified 28.x), and a music server
(Navidrome/Subsonic, Jellyfin, or Plex) reachable from the Docker host.

```bash
git clone https://github.com/scohoe/ownfm.git
cd ownfm
cp .env.example .env   # edit as needed
docker compose up -d --build
```

Services:
- OwnFM API + web UI: `http://<host>:4550`
- Icecast (broadcast mounts): `http://<host>:8000`

Verify:
```bash
curl http://localhost:4550/healthz          # {"ok":true,"openMode":true}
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

| Variable | Default | Description |
|---|---|---|
| `SERVER_PORT` | `4550` | HTTP port for API + web UI |
| `ADMIN_USER` | `admin` | Admin username |
| `ADMIN_PASSWORD` | *(empty)* | Empty ⇒ open dev mode (no auth) |
| `JWT_SECRET` | `ownfm-dev-secret-change-me` | JWT signing secret (change in prod) |
| `DATABASE_PATH` | `/data/ownfm.sqlite` | SQLite database path |
| `PLAYLIST_DIR` | `/playlists` | Shared volume for playlists + Liquidsoap config |
| `ICECAST_PUBLIC_URL` | `http://localhost:8000` | Public Icecast URL (used in stream URLs) |
| `ICECAST_INTERNAL_URL` | `http://icecast:8000` | Internal Icecast URL (Liquidsoap → Icecast) |
| `SERVER_INTERNAL_URL` | `http://server:4550` | Internal server URL (proxy for Liquidsoap) |
| `ICECAST_SOURCE_PASSWORD` | `hackme` | Icecast source password |
| `PLAYLIST_REFRESH_MINUTES` | `10` | Broadcast playlist refresh interval |
| `JWT_TTL_SEC` | `604800` | Token lifetime (seconds) |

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

| Path | Purpose | Milestone |
|---|---|---|
| `server/` | Backend: connectors, scheduler, API | M1+ |
| `engine/` | Liquidsoap + Icecast broadcast sidecars & glue | M2 |
| `web/` | Built-in web player UI (React/Vite) | M3 |
| `android/` | Kotlin app: phone + Android TV (connected & standalone) | M6 |
| `docs/` | schemas, API docs, setup guide | ongoing |
| `docker-compose.yml` | Top-level stack | M0 |

## Application surfaces

### Web player (`web/`)
Pages: Login, Stations (list + search/filter/sort), Station new/edit (preset gallery
with real-time search, rule builder with AND/OR groups, weights, caps, live pool
preview), Station detail (reorderable/persisted sections, broadcast + personal
players, pool health, sample tracks, refresh), Connections (setup + test + library
meta), Resources (status & resource monitor).

### Android (`android/`)
- Connected mode: server URL + login, station list, playback, Google Cast with
  expanded controls, persisted prefs.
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

## Testing

- Server: `cd server && npm test` (connectors, scheduler, API, REST).
- Typecheck: `cd server && npm run typecheck` (clean).
- Web: `cd web && npm run typecheck && npm run build` (clean).
- Docker: `docker compose config -q` (syntax).
- CI: `.github/workflows/ci.yml` runs server typecheck+tests, web typecheck+build,
  compose syntax, android lint.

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

| Milestone | Status | Notes |
|---|---|---|
| M0 Repo bootstrap | ✅ | |
| M1 Backend core + Subsonic | ✅ | Fastify + SQLite |
| M2 Broadcast engine | ✅ | Icecast + Liquidsoap; mksafe fix |
| M3 Web player UI | ✅ | React/Vite SPA |
| M4 Jellyfin + Plex connectors | ✅ | |
| M5 OpenSubsonic + M3U tuner | ✅ | |
| M6 Android scaffold | ✅ | builds green |
| M6b Android connected mode | ✅ | connected-mode UI, playback, Google Cast |
| M6b Android standalone mode | ⏳ | direct media-server login + on-device scheduler (pending) |
| M7 Emby/dayparting/ICY/idents | ⏳ | not started |

## Troubleshooting

- **Empty pool / "Pool is empty"**: widen include rules or check the connection's
  **Load library**. Verify the media server is reachable from the container
  (`docker compose exec server wget -qO- <server-url>`).
- **Broadcast silence**: Liquidsoap couldn't fetch media-server URLs. Ensure the
  server is reachable from the `liquidsoap` container and that Subsonic stream URLs
  carry auth in the query string (they do by default).
- **401 on /rest**: set `ADMIN_PASSWORD` in `.env` and pass the same credentials
  in the Subsonic client, or leave empty for open dev mode.
- **Container won't start**: check `docker compose logs server`.
- **`localhost` inside container ≠ host**: use LAN IP / `host.docker.internal`.
- **Fastify 400 on empty bodies**: omit `Content-Type` when no body.
- **Web bundle caching**: hard-refresh after rebuild.

## FAQ

See [docs/faq.md](docs/faq.md) for common questions (setup, stations, clients,
Android). Highlights:

- **Pool is empty / no-repeat auto-capped** — widen rules; see
  [docs/station-rules.md](docs/station-rules.md).
- **Broadcast silence** — media server must be reachable from the `liquidsoap`
  container; see [docs/testing-working-model.md](docs/testing-working-model.md).
- **401 on `/rest`** — set `ADMIN_PASSWORD` or leave empty for open dev mode.

## Contributing

Conventional Commits, PRs against `main` — see [CONTRIBUTING.md](CONTRIBUTING.md).
Contract rules for `StationRules`/`Track` schema changes: update
[docs/schema.md](docs/schema.md) and both platform implementations in the same PR.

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
