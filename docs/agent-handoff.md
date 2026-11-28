# OwnFM — Agent Handoff

> Refreshed 2026-11-20 for a **new session**. Supersedes all prior "post-M6" handoffs.
> **Current situation:** the stack is up and most features work, but broadcast streaming is
> still *not consistently right* (labels/metadata and per-player behavior). Start with §11 and
> the prompt in §14.

## 1. Project

OwnFM — self-hosted app that syncs a personal music library (Navidrome/Subsonic, Jellyfin,
Plex; Emby later) into 24/7 radio stations. Two modes: **Broadcast** (one shared Icecast MP3
stream — everyone hears the same timeline) and **Personal** (endless, non-repeating per listener).
Web player + Android app (phone/TV), standalone or connected.

- Repo: https://github.com/scohoe/ownfm (private) · local `C:\dev\ownfm`
- Owner: scohoe · License: proprietary (GPL-3.0 if published; GPL-3.0 assets added in a recent release commit)
- Recent commits: `6f4cf59` (proxy ICY metadata), `50e5b50` (full-pool playback + real ICY labels),
  `add3601` (license/landing/release), `2f27ae7` (npm workspaces/deps), `846f220` (settings/streaming/themes/player UX).

## 2. Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 Repo bootstrap | ✅ | |
| M1 Backend core + Subsonic | ✅ | Fastify + SQLite |
| M2 Broadcast engine | ✅ | Icecast + Liquidsoap; silence bug fixed (`mksafe`) |
| M3 Web player UI | ✅ | React/Vite SPA |
| M4 Jellyfin + Plex connectors | ✅ | |
| M5 OpenSubsonic + M3U tuner | ✅ | |
| M6 Android scaffold | ✅ | builds green |
| M6b Android connected mode | ✅ | UI, playback, Google Cast (commit `30cb1c6`) |
| M6b Android standalone mode | ⏳ | direct media-server login + on-device scheduler pending |
| M7 Emby/dayparting/ICY/idents | ⏳ | ICY implemented (still flaky — see §11); Emby/dayparting/idents pending |

## 3. Work completed across recent sessions

### 3.1 Foundation / engine
- Docker stack: server `:4550` (open mode), Icecast `:8000`, Liquidsoap (supervisor), Navidrome test `:4533`.
- Subsonic auth fix: `p=enc:<hex>` (root cause of "Unknown action" errors); Android connector synced.
- `regenerate()` caches tracks to `/playlists/cache/<slug>/<id>.mp3`, writes local paths into
  `/playlists/<slug>.m3u`, and regenerates `/playlists/radio.liq` (one Icecast mount per station).
- `engine/supervise.sh` watches `radio.liq` mtime and restarts Liquidsoap on change.

### 3.2 Playback proxy & reliability
- `/api/stations/:id/stream/live` (public) proxies the Icecast mount. Without `Icy-MetaData: 1`
  it buffers to an MP3 frame boundary for browser decode; with the header it forwards the mount's
  ICY metadata blocks and `icy-metaint`/`icy-name`/`icy-br` headers (proxy metadata fix, `6f4cf59`).
- `/api/proxy/stream?url=...` proxies media-server streams for Liquidsoap (origin validated).
- Both browser pages use the proxy URL as the in-page `<audio>` src (avoided cross-origin/src-rebind issues).
- Playlist and `radio.liq` writes are idempotent (no mtime churn); Liquidsoap playlist uses
  `reload=0, reload_mode="watch"`; `startedAt` is preserved across identical regenerations.
  These stopped the mid-track restarts and "same few songs" looping.

### 3.3 Tune-in links
- Root cause of links bouncing back to the SPA: saved `tuneInBaseUrl` was the web app itself
  (`http://192.168.1.75:4550`). Now `http://192.168.1.75:8000` (Icecast). `tuneInUrl()` in
  `app.ts` and `rest/routes.ts` honors the setting; empty = `ICECAST_PUBLIC_URL`.
- Settings page warns when the tune-in base matches `window.location.origin`, shows a link preview.
- Verified: `/api/stations/:id/stream` → `http://192.168.1.75:8000/dfwdrive.mp3`, mount answers 200 `audio/mpeg`.

### 3.4 Settings, accounts, themes, UI
- DB tables `users` + `settings`; scrypt hashing; user CRUD. Settings API + reset; stream quality
  flows into `radio.liq`. Player options on the Settings page and inline Player settings dialog.
- Six app-wide CSS-variable themes (`web/src/theme.ts`): **Midnight Radio (default)**, After Hours,
  Morning Drive, Daylight, Studio Dark, System; visual swatch picker. Animated CSS-only radio
  ambience (dial rings, glows, scanlines) + ON AIR / signal / tuner chrome; reduced-motion respected.
- Stations page: per-card live now-playing (pulsing dot, cover thumb, title/artist), gradient
  avatars, hover lift, "N live" count.
- Player page: centered responsive layout, artwork on the card (no thumbnail in the text row),
  synchronized crossfades of art/background/text, `aria-live` region, labelled audio, focus-managed dialog.

### 3.5 ICY now-playing (M7)
- m3u entries now carry `#EXTINF:<sec>,<artist> - <title>`, so Liquidsoap sends real ICY metadata.
- `BroadcastService.pollIcyMetadata()` fetches the mount with `Icy-MetaData: 1` every 5s, parses
  `StreamTitle`, and `findTrackByIcyTitle()` maps it to the current track (decodes HTML entities,
  e.g. `How It&#8217;s Done`). `/nowplaying` uses that as authoritative; the old time estimate is
  only a fallback. The old admin-API metadata push was **removed** (it overwrote real metadata).
- Cache limit raised from 8 to **200** tracks (`CACHE_TRACK_LIMIT`); `dfwdrive` has 148 pool tracks
  and all 148 are cached and present in the m3u (previously only 8 looped forever).
- Regression tests: `server/tests/broadcast-icy.test.ts` (4 cases).
- **2026-11-20 fix:** ICY polling read the first metadata block of a freshly opened Icecast
  connection, which describes a track from Icecast's burst buffer (seconds stale), causing
  `/nowplaying` to lag or show the wrong track. `pollIcyMetadata` now reads the current source
  title from Icecast admin stats (`/admin/stats`) every 3s, with ICY-stream parsing as fallback.
  `findTrackByIcyTitle` gained NFKC normalization and a title-only fallback. Admin title and
  `/nowplaying` now agree across track changes (verified through a full transition).

### 3.6 Validation performed
- Server: `npm run typecheck` clean; `npm test` — **7 files / 34 tests passing**.
- Web: `npm run typecheck` + `npm run build` clean; new bundle served by the rebuilt image.
- Docker: `docker compose up -d --build` repeatedly; mount `200 audio/mpeg`; proxy with/without
  `Icy-MetaData: 1` behaves as designed; `/nowplaying` and mount `StreamTitle` agreed in spot checks.

## 4. Resolved: Liquidsoap silent output

**Fixed.** Root cause was `fallback([radio, blank()])`: once Liquidsoap switched to the infinite
`blank()` fallback it never returned (blank never reaches a track boundary). Replaced with
`mksafe()`, a silence fallback that can be left. Broadcast audio verified at -13 / -9 dB on both
local Navidrome and a remote media server. Earlier investigation notes about `-91 dB` output,
`single()` and mjpeg cover art are historical — do **not** re-investigate unless silence returns.

## 5. Repository layout

```
ownfm/
  server/    Fastify API, SQLite, connectors, scheduler, broadcast engine
  engine/    icecast.xml, radio.liq, supervise.sh, rebuild-liq.sh
  web/       React/Vite SPA (pages/, theme.ts, styles.css)
  android/   phone + TV app
  docs/      handoff, api, schema, todo, plan, testing notes
  docker-compose.yml
```

Newer files: `server/src/services/{settings,users}.ts`, `server/tests/broadcast-icy.test.ts`,
`web/src/theme.ts`, `web/src/pages/{Player,Settings}.tsx`, `docs/todo.md`.

## 6. Key files

- `server/src/app.ts` — routes; `tuneInUrl()`, `/stream`, `/stream/live` (ICY-aware proxy), `/nowplaying`, settings/users.
- `server/src/broadcast/service.ts` — caching, m3u/radio.liq generation, ICY poll, `nowPlaying()`, `findTrackByIcyTitle()`.
- `server/src/services/settings.ts`, `server/src/services/users.ts` — settings/accounts.
- `server/src/config.ts`, `docker-compose.yml` — URLs/ports/env.
- `engine/supervise.sh` — Liquidsoap watchdog.
- `web/src/pages/{Stations,StationDetail,Player,Settings}.tsx`, `web/src/theme.ts`, `web/src/styles.css`.

## 7. How to run

```bash
cd server && npm run typecheck && npm test && npm run dev
cd web && npm run typecheck && npm run build && npm run dev
docker compose up -d --build
# Android: open android/ in Android Studio; ./gradlew assembleDebug
```

## 8. How to test / verify streaming

```bash
# Mount (direct)
curl -s --max-time 3 -H "Icy-MetaData: 1" http://localhost:8000/dfwdrive.mp3 -o /tmp/check.mp3
# Proxy (browser path and ICY path)
curl -s -D - --max-time 2 -o NUL http://localhost:4550/api/stations/<id>/stream/live
curl -s -D - --max-time 2 -H "Icy-MetaData: 1" -o NUL http://localhost:4550/api/stations/<id>/stream/live
# Metadata agreement
curl -s http://localhost:4550/api/stations/<id>/nowplaying
docker compose logs --tail=50 liquidsoap
```

Station id currently used: `b12d9981-1e4f-4006-90f3-174e1f0edef9` (`Dfwdrive`, Plex-backed, 148 tracks).

## 9. Known quirks / gotchas

1. `localhost` inside a container ≠ host; use LAN IP / `host.docker.internal`.
2. Fastify 400 on empty bodies with `Content-Type: application/json`; omit the header when no body.
3. `node:sqlite` is experimental but works on Node ≥22.5.
4. Liquidsoap 2.4.6 lacks `crossfade`/`fallback` params (`start_next`, `track_sensitive`); keep configs simple.
5. Icecast is digest-pinned LibreTime 2.4.4; Liquidsoap is digest-pinned 2.4.6. Both support AMD64/ARM64.
6. Port 8000 conflicts with MusicBrainz Picard — **do not run Picard while testing**; check `Get-NetTCPConnection -LocalPort 8000`.
7. Web bundle caching: hard-refresh after rebuild.
8. `tuneInBaseUrl` must be the **Icecast** address (port 8000), never the web app origin (4550).
9. ICY metadata is only delivered to clients that send `Icy-MetaData: 1`. The web UI
   shows the track from `/nowplaying` (polled every 3s) instead, so browsers still track
   changes even without in-stream metadata. Many browsers/players
   don't; the web UI shows the track from `/nowplaying` instead.
10. Liquidsoap HTML-escapes ICY titles (`&#8217;`) — decoding is implemented, but other odd
    encodings/separators could still break title matching.
11. Cached Plex MP3s contain mjpeg cover art; Liquidsoap logs `filesize and duration do not match`
    and occasional `Source left in the middle of a track: skipping current track` — a possible source
    of label drift after skips.
12. Remote Subsonic server (music.scohoe.com) is rate-limited; the `rt ft` and `90s rock` stations
    often have empty pools. Use `Dfwdrive` (Plex) for streaming tests.
13. Android lint requires a TV banner for Leanback; `local.properties` is gitignored.

## 10. Conventions

- Conventional Commits with milestone scope: `feat(m7): ...`, `fix(m6): ...`.
- One milestone / bounded slice per PR against `main`.
- Schema changes → update `docs/schema.md` + both platform impls in the same PR.
- Every milestone adds tests; never break the two-mode (broadcast/personal) guarantee.

## 11. Immediate next work — diagnose inconsistent streaming

**User's current report:** "Streaming kind of works, and kind of doesn't... sometimes correctly
labeled, sometimes not, and some players aren't showing track information." Do not assume it is
fixed; reproduce and isolate.

Suggested sequence:
1. **Establish ground truth for one station (`Dfwdrive`):**
   - Compare, at the same moment: Icecast `StreamTitle` (with `Icy-MetaData: 1`), server
     `/api/stations/<id>/nowplaying` (`track`, `index`, `positionSec`), and what the web Player shows.
   - Repeat across at least two track changes (tracks are ~3 min; use `docker compose logs -f liquidsoap`
     and watch `Switch to` / `Prepared` lines).
2. **Check Liquidsoap skips/reloads:** look for `Source left in the middle of a track`,
   "Reloading playlist", or restarts. Any skip invalidates the position estimate; confirm whether
   the ICY poll recovers within ~5s.
3. **Check metadata propagation:** verify the m3u still has 148 `#EXTINF` lines; confirm Liquidsoap
   sends metadata for every file (not just some). Test titles with punctuation/entities and
   multiple artists. Consider adding a Liquidsoap `on_track` HTTP callback if ICY parsing stays fragile.
4. **Test each client explicitly:** direct mount URL vs `/stream/live` proxy; with and without
   `Icy-MetaData: 1`; VLC/browser/new-tab/audio element. Record which clients request metadata
   (headers) — clients that don't request it will never show in-stream titles.
5. **Check playback lifecycle:** browser autoplay policy (needs user gesture), `src` rebinding,
   proxy keep-alive, and whether the mount ever stalls (capture N seconds and measure bytes/rate).
6. **Other stations:** confirm the Subsonic rate-limit issue and whether empty pools produce a
   silent/wrong mount; don't confuse that with the Dfwdrive issue.

After diagnosis: fix, add a regression test, update `docs/api.md`/`docs/todo.md`, run the full
validation suite, rebuild Docker, commit and push.

### Remaining roadmap (after streaming is solid)
- M7: Emby connector, dayparting, RDS metadata, top-of-hour idents.
- Android M6b standalone: direct media-server login, on-device scheduler, Media3, notification
  controls, TV/Leanback UX, station CRUD.
- Security polish (see `docs/todo.md`): httpOnly-cookie JWT, rate limiting, per-user settings.

## 12. Suggested next-agent prompt

Copy/paste this to start a new session:

```
Continue OwnFM from C:\dev\ownfm. Read docs/agent-handoff.md first.

Goal: diagnose and fix the remaining broadcast-streaming inconsistencies. The stack is up
(server :4550 open mode, Icecast :8000, Liquidsoap, Plex-backed "Dfwdrive" station with 148
cached tracks). Audio plays, but track labels/metadata are sometimes wrong or missing in some
players, and playback behavior still isn't fully reliable. Do NOT run MusicBrainz Picard
(port 8000 conflict).

Tasks:
1. Reproduce with station id b12d9981-1e4f-4006-90f3-174e1f0edef9. Compare, at the same time:
   Icecast StreamTitle (curl with -H "Icy-MetaData: 1"), GET /api/stations/<id>/nowplaying,
   and the web Player UI. Repeat across at least two track changes.
2. Inspect `docker compose logs -f liquidsoap` for skips/reloads ("Source left in the middle
   of a track", "Reloading playlist", restarts) and check whether labels recover after a skip.
3. Verify /playlists/dfwdrive.m3u still has all 148 tracks with #EXTINF lines and that Liquidsoap
   sends metadata for every file. Check title matching for punctuation/HTML entities in
   server/src/broadcast/service.ts (findTrackByIcyTitle / pollIcyMetadata).
4. Test both stream URLs — direct http://192.168.1.75:8000/dfwdrive.mp3 and
   /api/stations/<id>/stream/live — with and without Icy-MetaData: 1, and in at least two
   client types (browser <audio>, VLC or similar). Record which clients request metadata.
5. Fix the root cause(s), add/adjust tests, run: cd server && npm run typecheck && npm test;
   cd web && npm run typecheck && npm run build; docker compose up -d --build.
6. Update docs/agent-handoff.md, docs/api.md and docs/todo.md with findings, then commit and push.

Key files: server/src/app.ts (stream/live proxy), server/src/broadcast/service.ts (caching,
ICY poll, nowPlaying), engine/supervise.sh, web/src/pages/{Player,Stations,StationDetail}.tsx.
Useful command: docker compose logs -f liquidsoap
```

## 13. Useful commands

```bash
cd server && npm run typecheck && npm test && npm run build
cd web && npm run typecheck && npm run build
cd android && ./gradlew assembleDebug && ./gradlew lint
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
git log --oneline -10
```

## 14. Files of note

- `docs/api.md` — endpoint reference (settings, stream, proxy, nowplaying).
- `docs/todo.md` — living to-do list (security, M7, Android parity).
- `docs/schema.md`, `docs/plan.md`, `docs/testing-working-model.md`, `docs/m3u-tuner.md`.
- `.github/workflows/ci.yml` — CI definition.
- `docker-compose.yml` — full stack.
---

**Start here:** Read §11 (Next work) and the milestone table (§2). The broadcast
silent-output issue is resolved (mksafe). Current focus: Android standalone mode
(M6b) and M7 (Emby, dayparting, ICY, idents). Docs are in `docs/`; keep
`docs/schema.md` in sync on any schema change.
