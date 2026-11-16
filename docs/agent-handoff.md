# OwnFM — Agent Handoff (updated)

> Updated handoff capturing current state. Supersedes prior post-M6 handoff.

## 1. Project

OwnFM — self-hosted app connecting to music servers (Navidrome/Subsonic, Jellyfin,
Plex; Emby later) and turning your library into 24/7 radio stations. Two modes:
Broadcast (shared Icecast MP3 stream) and Personal (endless non-repeating per listener).
Plus web player and Android app (phone + TV), standalone or connected.

Repo: https://github.com/scohoe/ownfm (private) · local `C:\Users\scoho\ownfm`
Owner: scohoe · License proprietary (GPL-3.0 if published).

## 2. Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 Repo bootstrap | ✅ | |
| M1 Backend core + Subsonic | ✅ | Fastify + SQLite, 24 tests |
| M2 Broadcast engine | ✅ | Icecast + Liquidsoap; silent-output bug fixed (mksafe) |
| M3 Web player UI | ✅ | React/Vite SPA |
| M4 Jellyfin + Plex connectors | ✅ | |
| M5 OpenSubsonic + M3U tuner | ✅ | |
| M6 Android scaffold | ✅ | builds green |
| M6b Android connected mode | ✅ | UI, playback, Google Cast (commit 30cb1c6) |
| M6b Android standalone mode | ⏳ | direct media-server login + on-device scheduler (pending) |
| M7 Emby/dayparting/ICY/idents | ⏳ | not started |

## 3. What was done this session

### 3.1 Stack verified end-to-end
- Docker stack up: server :4550 (open mode), Icecast :8000, Liquidsoap, Navidrome (test) :4533.
- Navidrome test media server created with 8 sample tracks (genres Jazz/Rock/Pop/Electronic/Classical).
- Real OpenSubsonic server (music.scohoe.com) also connected successfully.

### 3.2 Bug fix: Subsonic auth
- `server/src/connectors/subsonic.ts` and Android `SubsonicConnector.kt`: password was sent as bare hex.
  Subsonic spec requires `enc:` prefix for hex passwords. Fixed → `p=enc:<hex>`.
- Commit: `fix(subsonic): send hex password with enc: prefix`.

### 3.3 Web UX: broadcast auto-play
- `web/src/pages/StationDetail.tsx`: broadcast stations now auto-play the live stream
  (radio feel) instead of auto-playing personal tracks. Personal tracks playable on demand.
- Stream URL shown as clickable link opening in new tab.
- Added Play button + autoplay error surfacing.

### 3.4 Broadcast engine: auto-mount new stations
- `server/src/broadcast/service.ts`: `regenerate()` now caches tracks to disk
  (`/playlists/cache/<slug>/<id>.mp3`) and writes local file paths in the m3u
  (avoids Liquidsoap fetching remote URLs → timeouts/rate-limits).
- `regenerate()` also regenerates `/playlists/radio.liq` (one mount per station)
  with `settings.request.timeout.set(120.)` and `normalize_url=false`.
- `engine/supervise.sh`: Liquidsoap supervisor that watches radio.liq mtime and
  restarts Liquidsoap on change (so new stations get mounts automatically).
- `docker-compose.yml`: liquidsoap uses supervisor; server gets ICECAST_INTERNAL_URL
  and SERVER_INTERNAL_URL.
- `engine/rebuild-liq.sh`: fixed (slug sanitization, no jq dependency).
- Commit: `feat(broadcast): auto-regenerate radio.liq and supervise Liquidsoap`.

### 3.5 Browser playback proxy
- `server/src/app.ts`: added `/api/stations/:id/stream/live` (proxies Icecast mount,
  buffers until MP3 frame boundary so browsers can decode).
- `server/src/app.ts`: added `/api/proxy/stream?url=...` (proxies media-server
  streams; origin validated against known connections).
- `StationDetail.tsx` uses `liveUrl` (proxy) for broadcast playback.
- Commit: `feat(web): proxy Icecast stream with MP3 frame alignment`.

## 4. Resolved: Liquidsoap silent output

**Fixed.** Root cause was `fallback([radio, blank()])`: once Liquidsoap switched to the
infinite `blank()` fallback it never returned to the playlist (blank never reaches a
track boundary). Replaced with `mksafe()`, which adds a silence fallback that can be
left. Cached MP3s with mjpeg cover art play correctly (audio verified -13 dB).

- Cached MP3 files decode fine (ffmpeg: -19.6 dB mean, -2.2 dB max).
- Liquidsoap decodes them as audio (`{codec: mp3, 44100Hz, 2 channel(s)}`).
- But the Icecast mount stream is -91 dB (silence).
- `single()` source switches to the track but output is silent.
- Even a simple stereo sine MP3 (no cover art) → "Switch to blank" (not played).
- A file WITH cover art (mjpeg) → "Switch to single" but still silent output.

Hypothesis: Liquidsoap 2.5.x may have an issue with the ffmpeg decoder producing
audio that doesn't reach the output, or the output.icecast encoder is misconfigured.
The `crossfade`/`fallback` params (`start_next`, `track_sensitive`) are unavailable
in 2.5.x (noted in quirks). Current config uses plain `fallback([radio, blank()])`.

Next agent should investigate:
- Test Liquidsoap with a minimal config playing a local MP3 to a file output
  (not icecast) to isolate whether audio is produced at all.
- Check if `output.file` or `output.dummy` produces audio.
- Try different encoder (`%mp3` vs `%wav`) or output method.
- Check Liquidsoap 2.5.x docs for `output.icecast` audio issues.
- Possibly the issue is the `video` track in cached files (mjpeg cover art)
  causing Liquidsoap to expect video; try stripping cover art from cached files.

## 5. Repository layout (unchanged)

```
ownfm/
  server/  engine/  web/  android/  docs/  docker-compose.yml
```

## 6. Key files changed this session

- `server/src/connectors/subsonic.ts` (auth fix)
- `android/.../connectors/SubsonicConnector.kt` (auth fix)
- `web/src/pages/StationDetail.tsx` (broadcast auto-play, Play button, link)
- `server/src/broadcast/service.ts` (disk caching, radio.liq regen)
- `server/src/app.ts` (proxy endpoints)
- `server/src/config.ts` (icecastInternalUrl, serverInternalUrl)
- `engine/rebuild-liq.sh` (slug sanitization, no jq)
- `engine/supervise.sh` (new)
- `docker-compose.yml` (supervisor, internal URLs)
- `.dockerignore` (new)

## 7. How to run

Backend (dev): `cd server && npm install && npm run typecheck && npm test && npm run dev`
Web (dev): `cd web && npm install && npm run typecheck && npm run build && npm run dev`
Full stack (Docker): `docker compose up -d --build`
Android: open `android/` in Android Studio; `gradlew assembleDebug`

## 8. How to test

- Server: `cd server && npm test` (24 tests, all passing)
- Typecheck: `cd server && npm run typecheck` (clean)
- Web: `cd web && npm run typecheck && npm run build` (clean)
- Docker: `docker compose up -d --build`, open http://localhost:4550

## 9. Known quirks (updated)

1. `localhost` inside container ≠ host. Use LAN IP / `host.docker.internal`.
2. Fastify 400 on empty bodies with `Content-Type: application/json`. Omit Content-Type when no body.
3. `node:sqlite` experimental but works on Node ≥22.5.
4. Liquidsoap 2.5.x: `crossfade`/`fallback` params (`start_next`, `track_sensitive`) unavailable. Keep configs simple.
5. Icecast image: `moul/icecast:latest`; Liquidsoap: `savonet/liquidsoap:rolling-release-v2.5.x`.
6. Android lint requires TV banner for Leanback launcher.
7. Gradle wrapper committed; `local.properties` gitignored.
8. Web bundle caching: hard-refresh after rebuild.
9. **NEW**: Liquidsoap outputs silence even with valid cached MP3s. Under investigation (see §4).
10. **NEW**: `host.docker.internal` resolves on host (Windows Docker Desktop) but media-server playUrls using it may not be browser-playable in all cases.

## 10. Conventions

- Conventional Commits with milestone scope: `feat(m7): ...`, `fix(m6): ...`.
- One milestone (or bounded slice) per PR against `main`.
- Schema changes → update `docs/schema.md` + both platform impls in same PR.
- Every milestone adds tests; no milestone may break the two-mode guarantee.

## 11. Next work

### ✅ Resolved this session (UI/UX + Android connected mode)
- UI/UX usability & design pass landed: design system, station editor, StationDetail
  with reorderable/persisted sections + broadcast/personal players, Stations list with
  search/filter/sort, Connections improvements, accessibility hints.
- Expanded station presets: radio styles + dynamic genre presets, collapsible
  sections, real-time search filtering.
- Branding: OwnFM logo (ownfm.svg), animated brand icon, GitHub link, sidebar.
- Resource & status monitor: dedicated `/resources` page (CPU, memory, uptime,
  per-station pool sizes) polling `/api/metrics`.
- Android M6b connected mode landed: station browsing, personal/broadcast playback,
  Google Cast (Cast SDK) with expanded controls, Prefs persistence.
- Station name auto-fills when selecting a preset or genre.

### Immediate (next focus): UI/UX usability & design pass
Focus: usability, design, and overall look/feel of stations and UI. Station
building features are implemented; now polish the experience. Priorities:
- Visual design system: consistent spacing, typography, color, cards, badges,
  empty states, loading skeletons, and responsive layout (phone/tablet/desktop).
- Station editor UX: clearer rule builder, better labels/help text, preset
  gallery with previews, validation inline, drag affordances, undo/remove
  confirmations, and compact/advanced modes.
- StationDetail: richer now-playing, pool health, sample tracks, playback
  controls, warnings, and clear broadcast vs personal affordances.
- Stations list: search/filter/sort, status badges, quick actions, empty state.
- Connections: setup wizard, test feedback, metadata browsing, error states.
- Accessibility: keyboard navigation, focus states, ARIA labels, contrast.
- Micro-interactions: toasts, transitions, disable states, optimistic updates.
- Android parity for station building UI later; web first.

### M7 (server side) — after station building
- Emby connector
- Dayparting (time-of-day rule overrides in scheduler)
- ICY/RDS now-playing metadata into Icecast mount
- Top-of-hour idents (Liquidsoap `single()` hooks, gated by `introIdents`)
- Tests: connector fixtures + scheduler dayparting

### Android M6b
- ✅ Connected mode: station browsing, playback, Google Cast (expanded controls).
- ⏳ Standalone mode: direct media-server login (Subsonic/Jellyfin; Plex OAuth next),
  on-device scheduler (shared StationRules), Media3/ExoPlayer personal playback,
  gapless background service, notification controls, artwork caching, bitrate caps,
  TV/Leanback UX, station CRUD UI.

### Suggested next agent order
1. UI/UX usability & design pass (web first): polish stations, editor, detail,
   connections, accessibility, and responsive layout.
2. Add/adjust tests for any new UI-facing API changes.
3. Then M7, then Android M6b/parity.

## 12. Useful commands

```bash
cd server && npm run typecheck && npm test && npm run build
cd web && npm run typecheck && npm run build
cd android && ./gradlew assembleDebug && ./gradlew lint
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
docker compose down
git log --oneline -10
```

## 13. Files of note

- `docs/plan.md` — original full roadmap.
- `docs/testing-working-model.md` — validation against real media server.
- `docs/m3u-tuner.md` — tuner registration.
- `.github/workflows/ci.yml` — CI definition.
- `docker-compose.yml` — full stack.

---

**Start here:** The stack is likely still running. Reproduce the silent-output issue:
`docker exec ownfm-liquidsoap-1 sh -c 'timeout 15 liquidsoap /tmp/testjazz.liq'` (a minimal single-file config).
Check if `/tmp/testjazz.mp3` (mount) produces audio. If silent, investigate Liquidsoap 2.5.x
decoder/output behavior. If audible, the issue is in the generated radio.liq or the cached
files.
