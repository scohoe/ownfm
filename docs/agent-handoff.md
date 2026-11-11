# OwnFM — Agent Handoff (post-M6)

> Use this document to onboard a new agent/session. It captures the full project state,
> how to run/test, conventions, known quirks, and the next work (M7 + Android features).

## 1. Project

**OwnFM** — self-hosted app that connects to your music servers (Navidrome/Subsonic,
Jellyfin, Plex; Emby later) and turns your library into **24/7 radio stations** you
create (genre groupings, artists, decades, custom rules with weights), running in two
modes:

- **Broadcast** — shared Icecast MP3 stream (like AzuraCast output). One timeline
  for everyone. Works in any web player, VLC, Sonos, hardware radios, cars.
- **Personal** — endless, non-repeating per-listener timeline (like Plexamp radio).

Plus a built-in web player and an Android app (phone + TV) that runs **standalone**
(no host server) or **connected** to an OwnFM server.

**Repo:** https://github.com/scohoe/ownfm (private) · local clone `C:\Users\scoho\ownfm`
**Owner:** scohoe (GitHub) · **License:** proprietary for now (GPL-3.0 if published later).

## 2. Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 Repo bootstrap | ✅ | Private monorepo, CI, conventions |
| M1 Backend core + Subsonic | ✅ | Fastify + SQLite, scheduler, station CRUD, 24 tests |
| M2 Broadcast engine | ✅ | Icecast + Liquidsoap sidecars, playlist service, verified live audio |
| M3 Web player UI | ✅ | React/Vite SPA, served by server |
| M4 Jellyfin + Plex connectors | ✅ | Plex via plex.tv PIN flow |
| M5 OpenSubsonic + M3U tuner | ✅ | `/rest/*`, M3U export, tuner docs |
| M6 Android scaffold | ✅ | Builds (assembleDebug + lint green), phone+TV, Compose, Media3 |
| M7 Emby / dayparting / ICY / idents | ⏳ | **Next up** |

## 3. Repository layout

```
ownfm/
  server/          backend: TS/Node (Fastify), SQLite, connectors, scheduler, broadcast, rest
  engine/          icecast.xml, radio.liq, rebuild-liq.sh
  web/             React/Vite SPA
  android/         Kotlin/Compose app (phone + TV)
  docs/            plan.md, schema (TBD), m3u-tuner.md, testing-working-model.md, this file
  docker-compose.yml
```

## 4. Architecture

```
web UI / Android (connected) ──┐
Plex/VLC/Sonos/car (broadcast) ─┼──▶ Station API ◀── Scheduler (rules → queue/playlists)
                                │        │
                                │        ├── Connectors: Subsonic | Jellyfin | Plex | (Emby)
                                │        └── BroadcastService → writes .m3u to shared volume
                                │
                                └── Engine (docker only): Liquidsoap → Icecast → per-station .mp3
```

- **Backend**: TypeScript/Node ≥22.5, Fastify, SQLite via built-in `node:sqlite` (no native deps).
- **Scheduler is dynamic**: reads live through connectors; no media copying.
- **Android standalone**: reimplements personal-mode scheduler in Kotlin; streams directly from media servers. Broadcast mode needs the server.

## 5. Key files

- `server/src/app.ts` — Fastify app factory, all routes, DI (connectorFactory, playlistDir).
- `server/src/connectors/{types,subsonic,jellyfin,plex,index}.ts` — connector contract + impls.
- `server/src/stations/{service,scheduler,schema}.ts` — station CRUD, personal-mode scheduler, zod rules.
- `server/src/broadcast/service.ts` — playlist generation, slugify, refresher.
- `server/src/rest/routes.ts` — OpenSubsonic subset.
- `server/src/db.ts` — SQLite schema (connections, stations, play_history).
- `web/src/` — React SPA.
- `android/...` — Kotlin app.
- `docs/plan.md` — full M0–M7 roadmap (original handoff).

## 6. Cross-platform contract (IMPORTANT)

`StationRules` and `Track` are a shared contract between the server (TS) and the
Android app (Kotlin). Any change MUST update `docs/schema.md` (create it if
missing) and both implementations in the same PR. Do not break the two-mode
guarantee: broadcast stays live 24/7, personal stays endless and non-repeating.

## 7. How to run locally

### Backend (dev)
```bash
cd server
npm install
npm run typecheck
npm test          # 24 tests
npm run dev       # or: npm run build && node dist/index.js  (port 4550)
```
Dev mode is **open** (no `ADMIN_PASSWORD`): no login required.

### Web (dev)
```bash
cd web
npm install
npm run typecheck
npm run build
npm run dev       # Vite on :5173, proxies /api to :4550
```

### Full stack (Docker)
```bash
cd ownfm
docker compose up -d --build
# web UI: http://localhost:4550  |  Icecast: http://localhost:8000
docker compose down        # keep data
docker compose down -v     # wipe volumes
```

### Android
Open `android/` in Android Studio, or:
```bash
cd android
$env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME="C:\Users\scoho\AppData\Local\Android\Sdk"
.\gradlew.bat assembleDebug   # build
.\gradlew.bat lint           # lint
```
`local.properties` is gitignored; create it with `sdk.dir=...` locally.

## 8. How to test

- **Unit/integration**: `cd server && npm test` (24 tests: subsonic, jellyfin, plex, scheduler, api, rest).
- **CI**: GitHub Actions runs server (typecheck+tests), web (typecheck+build), android (lint), compose syntax. All green on `main`.
- **Working model**: see `docs/testing-working-model.md`. Key gotcha: media server URLs must be reachable from inside the container — use the host's LAN IP or `http://host.docker.internal:<port>`, **not** `localhost`.

## 9. Known quirks / gotchas

1. **`localhost` inside the container** refers to the container, not the host. Always use LAN IP / `host.docker.internal` for media server URLs.
2. **Fastify 400 on empty bodies**: if `Content-Type: application/json` is sent with an empty body, Fastify rejects it. The web `api()` client now omits `Content-Type` when there's no body. Keep this in mind for new endpoints.
3. **`node:sqlite`** is used instead of `better-sqlite3` (no native deps). It's experimental but works on Node ≥22.5 and in the container.
4. **Liquidsoap 2.5.x** API differs from docs: `crossfade`/`fallback` param names (`start_next`, `track_sensitive`) are not available; keep configs simple.
5. **Icecast image**: `moul/icecast:latest`; **Liquidsoap image**: `savonet/liquidsoap:rolling-release-v2.5.x` (no `:latest` tag).
6. **Android lint** requires a TV banner for Leanback launcher activities.
7. **Gradle wrapper**: `gradlew` (Unix) + `gradlew.bat` (Windows) + `gradle/wrapper/gradle-wrapper.jar` are committed. `local.properties` is gitignored.
8. **Web bundle caching**: after rebuilding, hard-refresh the browser or bump the build.

## 10. Conventions

- **Conventional Commits** with milestone scope: `feat(m7): ...`, `fix(m6): ...`.
- One milestone (or well-bounded slice) per PR against `main`.
- Schema changes → update `docs/schema.md` + both platform implementations in the same PR.
- Every milestone adds tests; no milestone may break the two-mode guarantee.
- Private repo; add GPL-3.0 only when publishing.

## 11. Next work (M7 + Android features)

### M7 — Emby / dayparting / ICY / idents
- **Emby connector** (Jellyfin-family; minor API differences). Add `emby` case to `connectors/index.ts` and a connector (can share most of Jellyfin's code).
- **Dayparting**: `StationRules.dayparting` is already in the schema (reserved). Implement time-of-day rule overrides in the scheduler.
- **ICY/RDS now-playing metadata**: Liquidsoap `output.icecast` supports `icy_metadata` / `metadata` updates; wire the current track title into the mount.
- **Top-of-hour idents**: Liquidsoap `single()` source hooks; gate behind `introIdents` (already in schema, off by default).
- **Tests**: connector fixtures + scheduler dayparting tests.

### Android feature completion (M6b)
The Android app is a scaffold. To make it functional:
- **Standalone mode**: connection storage (DataStore), Subsonic connector already works; Jellyfin connector needs full implementation (port from server); Plex needs OAuth PIN flow.
- **Scheduler**: already ported; wire to a local station store.
- **Playback**: Media3 ExoPlayer service with foreground notification, gapless, next-track preloading.
- **Connected mode**: Retrofit client to OwnFM server API (`/api/*`), same UI backed by server.
- **TV UX**: focus-based navigation, leanback rows.
- **Station CRUD UI**, **now playing**, **up next queue**.

### Suggested next agent order
1. Start the stack locally (`docker compose up -d --build`) to have a live server for testing.
2. Implement M7 (smaller, completes the server side).
3. Then Android feature work (M6b) against the live server.

## 12. Useful commands

```bash
# Server
cd server && npm run typecheck && npm test && npm run build

# Web
cd web && npm run typecheck && npm run build

# Android
cd android && ./gradlew assembleDebug && ./gradlew lint

# Docker
docker compose up -d --build
docker compose logs -f server
docker compose down

# Git
git log --oneline -10
gh run list --limit 5
```

## 13. Files of note for the next agent

- `docs/plan.md` — original full roadmap.
- `docs/testing-working-model.md` — how to validate against a real media server.
- `docs/m3u-tuner.md` — tuner registration for Plex/Jellyfin/Subsonic.
- `docs/agent-handoff.md` — this document.
- `.github/workflows/ci.yml` — CI definition.
- `docker-compose.yml` — full stack.

---

**Start here:** run `docker compose up -d --build`, open http://localhost:4550, connect a media
server (use a LAN IP, not localhost), and verify stations + broadcast + personal modes work
end to end. Then proceed to M7.
