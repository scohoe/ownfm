# OwnFM — 24/7 Personal Radio from Your Media Server

> **Historical plan:** 2026-11-09. This document preserves the original scope
> and milestone plan; it is not the current implementation status. See
> [`status.md`](status.md) for the 2026-11-29 capability matrix and
> [`agent-handoff.md`](agent-handoff.md) for the current engineering handoff.
>
> **Original status:** Plan for handoff · **Owner:** user · **Date:** 2026-11-09
> Hand-off doc for OpenCode agents. Each milestone is scoped so a single agent can pick it up.
> **Name:** OwnFM · **Repo:** https://github.com/scohoe/ownfm

---

## 1. Problem

No existing tool combines: (a) media-server connectors across Subsonic/Navidrome, Jellyfin, Plex (Emby later); (b) user-created stations with typical + custom radio genre groupings; (c) 24/7 always-on-air experience both as a **shared real broadcast** (Icecast MP3 streams, like AzuraCast output) and a **personal endless emulation** (like Plexamp radio).

Closest prior art (do **not** reinvent shapes they already proved):

| Tool      | Lesson                                                                                  |
| --------- | --------------------------------------------------------------------------------------- |
| AzuraCast | Gold standard engine: Liquidsoap + Icecast. But file-based, no media-server connectors. |
| Octo      | Subsonic-centric radio that learns; per-user personal engagement.                       |
| SUB/WAVE  | Single shared Icecast broadcast, idioms for station identity. Navidrome-only.           |
| Plexamp   | Per-listener endless emulation UX is the bar for Personal mode.                         |
| Norrklang | Proves multi-backend (Navidrome/Subsonic/Plex/Jellyfin) connectors are feasible.        |

## 2. Goals / Non-goals

**Goals**

- Connect to one or more music servers: **Subsonic/OpenSubsonic (v1), Jellyfin (v2), Plex with plex.tv OAuth (v3), Emby (v4)**.
- User builds **stations** from library groupings: genre presets (Classic Rock, Hip-Hop, Ambient, Jazz, etc.), artists, decades/eras, playlists, moods, with weights and custom rules.
- Each station runs **24/7** in two modes:
  - **Broadcast**: MP3 Icecast stream `http://host:8000/<station>.mp3` — shared timeline, for web player, Sonos, VLC, hardware radios, cars.
  - **Personal**: endless non-repeating timeline per listener, in the built-in web player / Android app.
- Built-in **web player**: station tiles, now-playing, per-station history.
- **Android app** (phone + Android TV):
  - **Connected mode**: logs into the user's OwnFM server (docker) — browse/listen, cast/skip, station creation allowed.
  - **Standalone mode**: runs on-device without the server — logs in _directly_ to media servers (Plex/Jellyfin/Subsonic), creates stations, plays personal endless radio locally with the on-device engine. (Broadcast mode requires the server; standalone = personal mode only + direct server streaming.)
- Music-only core. **Non-goals / explicitly deferred**: AI DJ/voice, TTS, jingles/idents (schema hooks reserved, disabled by default), RDS/ICY now-playing metadata (cheap; Phase 3), podcast/video content.

## 3. Architecture

```
   web UI ───┐                    ┌── Connectors: Subsonic | Jellyfin | Plex | Emby
 Android ────┼──▶ Station API ◀───┤      (t → unified track model)
 Plex/VLC/ ──┤    (auth, CRUD,    │
 Sonos/car ──┘     playback)      │
                                  ├── Scheduler: station rules → ordered stream,
                                  │   no-repeat windows, artist separation, weights
                                  └── Engine (docker only): Liquidsoap sidecar
                                      → Icecast sidecar → per-station MP3 URL
```

- **Backend**: TypeScript/Node. SQLite for state. Docker Compose (app + liquidsoap + icecast).
- **Scheduler is dynamic**: reads live library through connectors — no media copying/duplication; newly added tracks are immediately available.
- **Standalone app engine (Android)**: reimplements the personal-mode scheduler in Kotlin (shared rule schema, server-tolerant), decodes via Media3/ExoPlayer streaming directly from the media server. No Liquidsoap on device.
- **Surfaces for existing apps**: Icecast MP3 URLs (universal); thin **OpenSubsonic-compatible subset** served by backend so stations appear in Feishin/Ultrasonic/Amperfy etc.; optional M3U tuner registration to add broadcasts into Plex/Jellyfin clients.

## 4. Core data model (shared across server + Android)

```ts
Connection   { id, type: subsonic|jellyfin|plex|emby, name, auth: {…per type},
               libraryIds: string[], lastSync }
Track        { connId, id, artist, album, title, genre, year, duration, coverUrl,
               playUrl, extra: { playCount, rating? } }   // normalized
Station      { id, name, mode: broadcast|personal|both, description, artwork,
               rules: StationRules, active: bool, createdForUser? }
StationRules { include: [ {type: genre|artist|decade|playlist|all, value, weight} ],
               exclude: [same], artistSeparation: int,   // tracks by same artist
               noRepeatHours: int,                        // auto-capped by pool size
               dayparting?: [ {hours, ruleOverrides} ],   // Phase 3
               crossfadeSec: int, introIdents?: hook }    // reserved, off
```

**Pool-size guardrail**: scheduler warns in UI when a rule set resolves to a pool too small for `noRepeatHours` over 24/7 play; auto-relaxes the window when impossible.

## 5. Backend API sketch (v1)

```
POST   /api/connections                 attach + test a media server (OAuth flows for Plex)
GET    /api/library/meta                genres, decades, playlist list, stats per connection
POST   /api/stations  /:id  DELETE      CRUD (rules schema above)
GET    /api/stations/:id/personal       → endless queue endpoint (next track(s), sealed by user)
GET    /api/stations/:id/stream         → redirect/info to Icecast URL (broadcast mode)
GET    /rest/*                          minimal OpenSubsonic subset (stations as media)
POST   /api/stations/:id/m3u            M3U export for tuner/external registration
```

Auth: local accounts (server mode); Plex OAuth for Plex connections; per-user personal timelines.

## 5b. Repository setup — M0

Create and scaffold the GitHub repository **`scohoe/ownfm`** (monorepo) under https://github.com/scohoe — using the account's `gh` CLI credentials already available locally (fall back to user auth-token flow if not logged in).

Structure:

```
ownfm/
  server/        backend (M1+): TS/Node, Fastify, SQLite
  engine/        liquidsoap+icecast compose assets & glue (M2)
  web/           web player UI (M3)
  android/       Kotlin app: phone + Android TV (M6)
  docs/          schema.md, api.md, setup guide
  docker-compose.yml   top-level, brings server+engine up
```

M0 acceptance checklist (agent does all):

- `gh repo create scohoe/ownfm --private` — **private repo** under the user's `scohoe` account; if `gh` is not authenticated, first run `gh auth login` with the user.
- Seed the repo with this plan as `docs/plan.md` plus a README (name OwnFM, one-liner, "in development" status)
- License: omit until the user decides to publish; when publishing, default suggestion GPL-3.0. For now add a proprietary/"all rights reserved" note in the README footer.
- CI: GitHub Actions — `server/` typecheck + fixture-based tests; `android/` lint/assemble skipped gracefully until M6; docker-compose smoke build
- Repo conventions: conventional commits, PR template, CODEOWNERS (user)
- Origin configured, initial push to `main`

## 6. Workstreams & milestones

> **M0 (repo bootstrap, §5b) runs before everything below.**

### M1 — Backend core + Subsonic (docker)

1. Scaffold backend (TypeScript/Node, Fastify or similar), SQLite, docker-compose with sidecars.
2. **Subsonic/OpenSubsonic connector** (`search3`, `albumList2?genre=`, `getStarred2`, random, `stream` URLs).
3. Scheduler personal mode (endless queue, no-repeat, artist separation, weights) + pool guardrail.
4. Station CRUD API + rules validation. Acceptance: curl-create a station → GET `/personal` yields an infinite, rule-respecting, non-repeating queue.

### M2 — Broadcast engine (docker)

1. Liquidsoap sidecar wired via telnet/annotations + fallback playlists refreshed by scheduler.
2. Icecast sidecar, one mount per broadcast station, MP3 192kbps default (bitrate configurable).
3. Acceptance: `http://host:8000/station-x.mp3` plays indefinitely in VLC/Sonos for two clients → identical timeline.

### M3 — Web player UI

Station tiles with artwork, create/edit station wizard (genre presets auto-built from library metadata, custom rules editor with weights), now-playing screen, per-station play history, connection setup screen (incl. Plex OAuth), repeat-window warnings surfaced in UI.

### M4 — Jellyfin + Plex connectors

Jellyfin (REST, genres, filters, auth by server+user). Plex: plex.tv OAuth, music sections, stream/transcode URL minting. Plex playlist-sync option (mirrors station pool/queue into a Plex playlist so Plex clients can approximate personal mode).

### M5 — OpenSubsonic subset + M3U/tuner integration

Minimal `/rest` endpoint set so stations show up in typical Subsonic apps; M3U export; docs for registering broadcasts in Jellyfin (internet radio via M3U tuner) and Plex (Live TV tuner) so Finamp/Plex clients can tune in.

### M6 — Android app (phone + Android TV)

Kotlin, Jetpack Compose (+ Compose TV / Leanback), Media3/ExoPlayer:

1. **Standalone core**: direct login to Subsonic + Jellyfin (Plex OAuth on-device next), local scheduler (shared `StationRules` schema in Kotlin), endless personal playback (gapless, background service, notification controls).
2. TV identity: focus-based UI (tiles + now playing), banner/leanback support.
3. **Connected mode**: attach to an OwnFM server (URL + login) — same UI, backed by server API, can create stations, listen to broadcast URLs too.
4. Artwork caching, bitrate caps on cellular, keep-alive of the 24/7 "on air" session (sticky notification, battery-exemption guidance).

### M7 — Emby connector, dayparting, ICY metadata, OpenSubsonic enhancements

Emby (Jellyfin-family API with capability differences), dayparting, per-mount ICY/RDS now-playing metadata (car displays), optional `introIdents` hook activation (top-of-hour single-source filler) — schema already reserved.

### Deferred / optional (design for, don't build)

- **AI/TTS persona layer**: modular plugin contract only; off by default; end-user opt-in. Primary-server broadcast dir remains pure music unless enabled.
- Idents/jingles pipeline (Liquidsoap `single()` source hooks exist in engine already).

## 7. Tech choices (locked for consistency)

- Server: TypeScript (Node ≥ 22), Fastify, SQLite (better-sqlite3), docker-compose.
- Engine: Liquidsoap 2.x + Icecast2 sidecars; app↔Liquidsoap via telnet socket.
- Android: Kotlin, minSdk 26, Compose + Media3, Retrofit/OkHttp; media sessions forecast via existing Android media routing.
- Testing: connector fixtures (recorded API payloads) so agents don't need live servers; scheduler unit tests (repeatability windows, weights).

## 8. Agent handoff conventions

- **M0 runs first**: repo setup (`scohoe/ownfm`, private) must land before any milestone PRs, so everything is branch/CI-based from the start.
- One milestone per agent; M0 → M1-M3 sequential; M4/M5 can parallelize after M2; M6 depends only on M1's schema/API docs (standalone mode); M7 last.
- Keep the `StationRules`/`Track` schemas in one canonical file per platform (TS + Kotlin) documented in `/docs/schema.md`; any change is a breaking-API bump to review.
- Every milestone adds docker-compose smoke test + fixture tests; no milestone may break the two-mode guarantee (broadcast stays live, personal stays endless).
- Repo is private; when the user later opts to publish, add GPL-3.0 and a public README before flip.
