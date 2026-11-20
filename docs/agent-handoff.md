# OwnFM — Agent Handoff (updated)

> Updated handoff capturing current state. Supersedes prior post-M6 handoff.

## 1. Project

OwnFM — self-hosted app connecting to music servers (Navidrome/Subsonic, Jellyfin,
Plex; Emby later) and turning your library into 24/7 radio stations. Two modes:
Broadcast (shared Icecast MP3 stream) and Personal (endless non-repeating per listener).
Plus web player and Android app (phone + TV), standalone or connected.

Repo: https://github.com/scohoe/ownfm (private) · local `C:\dev\ownfm`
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
| M7 Emby/dayparting/ICY/idents | ⏳ | ICY metadata done; Emby/dayparting/idents pending |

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

### 3.5 Browser playback proxy (previous session)
- `server/src/app.ts`: added `/api/stations/:id/stream/live` (proxies Icecast mount,
  buffers until MP3 frame boundary so browsers can decode).
- `server/src/app.ts`: added `/api/proxy/stream?url=...` (proxies media-server
  streams; origin validated against known connections).
- `StationDetail.tsx` uses `liveUrl` (proxy) for broadcast playback.
- Commit: `feat(web): proxy Icecast stream with MP3 frame alignment`.

### 3.6 Settings, user accounts, player page (this session)
- DB: added `users` + `settings` tables; scrypt password hashing; user account CRUD API.
- Settings API: `GET/PATCH /api/settings`, reset; stream quality (bitrate/sample rate/channels) flows into Liquidsoap `radio.liq`.
- Player page: new route `/stations/:id/player` with live now-playing metadata (polls `/api/stations/:id/nowplaying`), album art background, fade transitions, search links, copy-stream-link buttons, inline settings panel.
- Added player-presentation settings (albumArtAsBackground, blur, overlay, fade, settings button, etc.).
- Fixed port conflict: MusicBrainz Picard was bound to :8000, blocking Icecast. Killed Picard; Icecast now serves MP3 on :8000. Verified mount returns MPEG ADTS.
- Docker stack rebuilt and running.

### 3.7 Streaming validation + playback reliability (this session)
- Verified Icecast mount `http://localhost:8000/dfwdrive.mp3` returns MPEG ADTS (128 kbps) with `icy-metaint`.
- Diagnosed in-page playback failures: React-controlled `src` was being rebound on re-render
  (Play button imperatively switched to proxy URL while JSX kept direct-mount URL), plus
  cross-origin/CORS and missing frame alignment on first load. Fixed by using the same-origin
  frame-aligned proxy (`/api/stations/:id/stream/live`) as the in-page `src` on both
  StationDetail and Player pages, and removing imperative src rebinding.
- Made `/stream/live` public (no auth) so browser `<audio>` can load it without a Bearer token;
  added `Accept-Ranges: none` and CORS headers to proxy responses.
- Added ICY now-playing metadata (M7): server pushes `Artist - Title` to Icecast admin API on
  regenerate and every 15s; mount now exposes `StreamTitle` via `icy-metaint`; web Player
  displays current track via `/nowplaying`.
- Validated proxy endpoint returns 200 audio/mpeg and keeps connection alive.
- Fixed repeated-track / partial-song playback: made playlist and radio.liq writes idempotent (no mtime churn), switched Liquidsoap playlist to `reload_mode=watch` with `reload=0`, and preserved `startedAt` across identical regenerations.

### 3.8 Tune-in link fix + Stations page now-playing (this session)
- **Tune-in root cause**: the saved `tuneInBaseUrl` setting was `http://192.168.1.75:4550`
  (the web app itself, port 4550) instead of Icecast (port 8000). Every tune-in link therefore
  hit the SPA catch-all → served `index.html` → "redirects back to base url".
  Fixed the stored value to `http://192.168.1.75:8000`; verified `/api/stations/:id/stream`
  now returns the Icecast URL and the mount answers 200 `audio/mpeg`.
  (Server wiring was already correct: `tuneInUrl()` honors the setting, empty = ICECAST_PUBLIC_URL.)
- Settings page: added an inline warning when "Tune-in base URL" matches the app's own origin
  (`window.location.origin`), plus clearer hint text ("Icecast address, usually port 8000, not
  the web app") and a preview of the resulting link shape.
- Stations page: each station card now shows live now-playing (pulsing green dot, cover art
  thumb, title/artist) polled from `/api/stations/:id/nowplaying` every 10s; personal-only
  stations show a muted "Personal · endless mix" line. Added per-station gradient avatar
  chips, card hover lift, `prefers-reduced-motion` support, "N live" count in the header, and
  removed redundant toolbar help text.
- Web typecheck/build clean; Docker rebuilt; new bundle verified served (`index-CiNR6CRc.js`).

### 3.9 Themes + radio ambience (this session)
- Added app-wide theme system: `web/src/theme.ts` with six themes — **Midnight Radio (default)**,
  After Hours, Morning Drive, Daylight, Studio Dark, System. Themes are CSS variable overrides
  applied via `document.documentElement.dataset.theme`; `System` follows OS light/dark changes.
  Settings page now has a visual swatch picker with live preview.
- Server: widened the settings `theme` enum and changed the default to `radio`; live DB setting
  migrated from `system` to `radio` via the API.
- Radio feel: added a fixed CSS-only ambience layer (slowly rotating dial rings, drifting glow,
  faint scanlines — transform/opacity animations on composited layers, `contain: strict`),
  plus sidebar chrome: pulsing "ON AIR 24/7" badge, animated signal bars, and a sweeping tuner
  needle. All animations respect `prefers-reduced-motion` and hide on narrow screens.
- Introduced `--on-accent` so button text stays legible across amber/blue light/dark themes.
- Verified: server typecheck + 30 tests pass, web typecheck/build clean, Docker rebuilt,
  `data-theme` default persisted, Icecast mount still 200 `audio/mpeg`.

### 3.10 Player page: centered, responsive, accessible, smooth art (this session)
- Rebuilt Player layout as centered class-based CSS (`.player-shell` max-width 760px, flex-centered
  card) instead of inline styles; collapses to a single centered column on narrow screens.
- Moved cover art out of the now-playing row into the main `.player-artwork` card element; the same
  `displayedTrack` now drives card art, page background, track text, search links and media-session
  metadata, all crossfading together via one shared fade state (reduced-motion respected).
- Added accessibility: `aria-live="polite"` now-playing region, `aria-label` on both audio elements,
  `role="status"` for playback errors, semantic heading order, `sr-only` loading status, Escape
  handling plus focus restore for the settings dialog.
- Added `coverUrl` to the web `Track` type so personal-mode tracks also show artwork.
- Verified: web typecheck/build clean, Docker rebuilt, new bundle served, `nowplaying` returns a
  cover URL for the artwork.

### 3.11 Full-pool playback + authoritative ICY labels (this session)
- Root cause of "stuck on the first few tracks": `regenerate()` cached only `pool.slice(0, 8)` and
  the m3u had 8 entries, so Liquidsoap looped those 8 forever (pool actually has 148 tracks).
  Now caches up to 200 tracks with a short inter-download delay; verified 148/148 cached and in
  `/playlists/dfwdrive.m3u`.
- Root cause of wrong labels: `/nowplaying` was a server-side time estimate that drifted whenever
  Liquidsoap skipped/restarted. Now the m3u carries `#EXTINF:<sec>,<artist> - <title>` lines so
  Liquidsoap attaches real metadata, and the server polls the mount with `Icy-MetaData: 1` every
  5s to read the actual `StreamTitle`. The estimate is only a fallback.
- Liquidsoap HTML-escapes ICY metadata (`How It&#8217;s Done`); added entity decoding in
  `findTrackByIcyTitle()` (exported) with 4 regression tests. Verified live: mount StreamTitle and
  `/nowplaying` now agree (e.g. `LISA - Elastigirl`, index 1 of 148).
- Removed the old server-driven admin-API metadata push (it overwrote Liquidsoap's real metadata).
- Server typecheck + 34 tests pass; Docker rebuilt.

### 3.12 ICY metadata through the live proxy (this session)
- Some players showed no track info because `/api/stations/:id/stream/live` strips ICY metadata.
  The proxy now accepts `Icy-MetaData: 1`, requests it from Icecast, passes metadata blocks through
  verbatim and forwards `icy-metaint`, `icy-name`, `icy-br` etc. Requests without that header still
  get clean frame-aligned audio (no metadata bytes to corrupt browser decoding).
- Verified: proxy with `Icy-MetaData: 1` returns `icy-metaint: 16000` and a real `StreamTitle`;
  without it, no `icy-metaint`. Server typecheck + 34 tests pass; Docker rebuilt.
- Ran server tests (30 passing) and web typecheck/build (clean); rebuilt Docker; verified mount.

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
11. **NEW**: Port 8000 conflicts with MusicBrainz Picard (and possibly other apps). If Icecast won't bind or mounts return non-MP3, check `Get-NetTCPConnection -LocalPort 8000` and close the conflicting process.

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

### ✅ Resolved this session (settings + player)
- Settings foundation implemented: `users` + `settings` tables, scrypt password hashing,
  user account CRUD, settings API (stream quality + player options), web Settings page.
- Stream quality setting flows into Liquidsoap `radio.liq` encoder config.
- Web Player and Settings pages implemented; player options are applied in the Player page,
  including the six-theme picker. See `docs/todo.md` for remaining security/player work.

### ✅ Resolved this session
- Liquidsoap silent output fixed (mksafe). Broadcast audio verified on both
  local Navidrome and remote media server (-13 / -9 dB). M2 complete.
- Station building UX implemented (`feat(stations)`): expanded rule types, AND/OR
  groups, weights/caps, live pool preview, presets, drag-and-drop ordering,
  empty-pool warnings; web editor + API + tests; Android models synced.


### Immediate (next focus): Remaining M7 + playback verification
- Verify in-page playback across Chrome/Firefox/Edge on StationDetail + Player pages (proxy src).
- Complete M7: Emby connector, dayparting, top-of-hour idents.
- Keep an eye on port 8000 conflicts (Picard etc.).

### UI/UX usability & design pass (follow-up)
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

**Start here:** Streams are now working after freeing port 8000 from MusicBrainz Picard.
Verify the mount returns MP3:
`curl -s --max-time 3 http://localhost:8000/dfwdrive.mp3 -o /tmp/check.mp3 && file /tmp/check.mp3`
If it reports MPEG ADTS, Icecast/Liquidsoap are healthy. Next session should focus on
end-to-end playback validation in the web player and Android, plus ICY now-playing metadata (M7).
