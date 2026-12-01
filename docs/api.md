---
title: "HTTP API reference"
description: "REST endpoints, authentication, and the OpenSubsonic subset."
sidebar_label: "HTTP API"
sidebar_position: 1
---

# OwnFM — API Reference

Base URL: `http://<host>:4550`. Most `/api/*` routes require a Bearer token.
Open mode is available only outside production when `ADMIN_PASSWORD` is empty;
the production container rejects open mode and default/placeholder secrets.
The public exceptions are `/healthz`, `/api/auth/login`, and
`/api/stations/:id/stream/live`. The broadcast proxy uses a separate capability.

Auth header: `Authorization: Bearer <token>`.

## Auth

### `POST /api/auth/login`

Body: `{ "username": string, "password": string }`.
Returns: `{ token, openMode, user? }`. Both fields are required by validation. In open mode
routes are effectively open regardless of this token; when local user accounts exist, they
are authenticated here first (legacy env admin is a fallback). Failed attempts are
limited per client IP and username (default 5 per 15 minutes). Excess attempts return
HTTP 429 with `Retry-After`; a successful login clears that identity's failure history.

### Health / status

- `GET /healthz` → `{ ok, openMode, version }`
- `GET /api/metrics` (and aliases `/api/resource-usage`, `/api/resources`, `/api/status`, `/api/resource`, `/api/usage`, `/api/monitor`, `/api/resource-monitor`) → resource metrics `{ ok, openMode, uptimeSec, memory, cpu, app, timestamp }`.

## Connections

- `GET /api/connections` → `Connection[]`
- `GET /api/connections/:id` → `Connection`
- `POST /api/connections` body `CreateConnection` → `Connection` (201)
- `PATCH /api/connections/:id` body partial → `Connection`
- `DELETE /api/connections/:id` → 204
- `POST /api/connections/:id/test` → `{ ok, serverVersion?, error? }`
- `GET /api/connections/:id/meta` → `LibraryMeta` (genres, decades, playlists). Touches lastSync.

Connection reads are available to authenticated users, but responses contain
`auth: {}` and `authConfigured` instead of stored credentials. Create, patch,
delete, test, and Plex PIN routes require an administrator token.

In production, the `auth` object is encrypted at rest with AES-256-GCM using
`CREDENTIALS_ENCRYPTION_KEY`; existing plaintext rows migrate automatically at
startup. Development without a key retains legacy plaintext storage.

- `POST /api/connections/plex/pin` → `{ id, code, clientId, authUrl }` (admin; Plex OAuth PIN flow)
- `GET /api/connections/plex/pin/:id` → `{ id, claimed, authToken }`

### CreateConnection body

```json
{
  "type": "subsonic" | "jellyfin" | "plex" | "emby", // emby is reserved, not implemented
  "name": "string",
  "baseUrl": "https://...",
  "auth": { "username", "password", "token", "plexToken" },
  "libraryIds": ["..."]
}
```

`libraryIds` is persisted for future library selection but is not currently used
by connector pool resolution.

## Stations

- `GET /api/stations` (optional `?resources=1` to include `poolSize`) → `Station[]`
- `GET /api/stations/:id` → `Station`
- `POST /api/stations` body `CreateStation` → `Station` (201). Triggers broadcast regenerate if broadcast mode.
- `PATCH /api/stations/:id` body partial → `Station`. Invalidates pool cache; regenerates broadcast if applicable.
- `DELETE /api/stations/:id` → 204
- `POST /api/stations/:id/resolve` → `{ ...PoolInfo, sample: Track[] }` (forces pool rebuild)
- `GET /api/stations/:id/resources` (and `/resource-usage`) → `{ stationId, name, ...PoolInfo }`
- `POST /api/stations/preview` body `{ rules, connectionId?, connectionIds? }` → `{ ...PoolInfo, sample: Track[] }`
- `GET /api/stations/presets` (and `/api/presets`) → `StationPreset[]`
- `POST /api/stations/from-preset` body `{ presetId, name?, mode?, description? }` → `Station` (201)
- `GET /api/stations/:id/personal?n=10` → `{ station, listener, tracks: Track[] }` endless queue
- `GET /api/stations/:id/stream` → `{ url, liveUrl, mount, slug }` (broadcast only)
- `GET /api/stations/:id/stream/live` → proxied Icecast MP3 (public). Without `Icy-MetaData: 1`
  it is frame-aligned audio for browsers; with that header it forwards the mount's ICY metadata
  blocks and `icy-metaint`/`icy-name` headers so media players show the current track.
- `GET /api/stations/:id/nowplaying` → `{ track, index, positionSec, totalSec, startedAt, tracks }`
- `POST /api/stations/:id/broadcast/refresh` → `{ slug, trackCount, path }`
- `GET /api/stations/:id/m3u` → M3U playlist (broadcast mount URL or personal pool URLs; requires auth in non-open mode)

### CreateStation body

```json
{
  "name": "string",
  "mode": "broadcast" | "personal" | "both",
  "description": "string",
  "artwork": "https://..." | null,
  "rules": StationRules,
  "active": true
}
```

## Proxy

- `GET /api/proxy/stream?url=<media-server stream url>&token=<capability>` → streams bytes.
  Outside development open mode, `token` must match `BROADCAST_PROXY_SECRET`.
  Origin is also validated against known connections.

## OpenSubsonic subset (`/rest/*`)

Standard Subsonic-style responses wrapped in `{ "subsonic-response": { status, version, ... } }`.

- `GET /rest/ping` → `{ serverVersion }`
- `GET /rest/getLicense` → `{ license: { valid: true } }`
- `GET /rest/getInternetRadioStations` → `{ internetRadioStations: { internetRadioStation: [{ id, name, streamUrl, ... }] } }` (active broadcast stations only)
- `GET /rest/getPlaylists` → stations as playlists
- `GET /rest/getPlaylist?id=<stationId>` → `{ playlist: { id, name, songCount, entry: [...] } }`
- `GET /rest/stream?id=<base64url track key>` → 501 (not implemented in M5; use internet radio stations)
- `GET /rest/getCoverArt` → 404 (not implemented in M5)

Auth: in non-open mode, pass `?u=<admin>&p=<password>` (plain or hex-encoded).
Failed REST authentication shares the login throttle and returns HTTP 429 with
`Retry-After` after the limit. Stations appear under **Internet Radio** in Subsonic clients.

## Settings

All settings routes require an administrator token outside development open mode.
The main web Player currently loads `/api/settings`, so non-admin users cannot
open that page until player-readable settings are split from admin settings.

- `GET /api/settings` → `{ stream: {...}, player: {...} }`
- `PATCH /api/settings` body partial `{ stream?, player? }` → updated settings. Triggers broadcast regenerate (stream quality).
- `POST /api/settings/reset` → resets to defaults.

### Stream quality (`stream`)

`{ bitrateKbps: 32..320, sampleRate: 22050|32000|44100|48000, channels: 1|2, format: "mp3", tuneInBaseUrl: string }`

`tuneInBaseUrl` (optional) overrides the public base URL used for tune-in links, copy-link buttons, and M3U/OpenSubsonic stream URLs (e.g. `https://radio.example.com:8000`). Empty = server default (`ICECAST_PUBLIC_URL`).

### Player options (`player`)

`{ autoplayBroadcast, defaultVolume (0..1), showStreamUrl, showTuneInLink, showAlbumArt,
showHistory, showTrackProgress, showVolumeControls, showStationDescription, showPoolTracks,
showSearchLinks, albumArtAsBackground, backgroundBlurPx, backgroundOverlay, fadeTransition,
fadeDurationMs, showSettingsButton, layout: "horizontal"|"vertical",
tunerMotion: "animate"|"mouse"|"off", theme: "radio"|"neon"|"dawn"|"light"|"dark"|"system" }`

`radio` (Midnight Radio) is the default app-wide theme; `system` follows the OS light/dark
setting. Themes are applied via CSS variables on `document.documentElement[data-theme]`.

## User accounts

All user-management routes require an administrator token outside development
open mode. The last remaining administrator cannot be deleted or demoted.

- `GET /api/users` → `User[]` (`{ id, username, role, createdAt, updatedAt }`)
- `POST /api/users` body `{ username, password (min 8), role? }` → `User` (201). 409 if username exists.
- `PATCH /api/users/:id` body `{ password?, role? }` → `User`.
- `DELETE /api/users/:id` → 204.

Passwords are stored hashed (scrypt) with a per-password salt; plaintext is never persisted or logged.

## Errors

Errors are JSON `{ "error": string | object }` with appropriate HTTP status codes (400 validation, 401 auth, 403 admin role required, 404 not found, 409 conflict,
429 throttled, 501 not implemented, 502 upstream).

## Notes

- Personal queue is per-listener and persisted in `play_history` for no-repeat across sessions.
  The server can continue returning tracks, but the main web Player fetches only
  12 and Android connected mode requests one; client queue parity remains open.
- Broadcast stations are shared timelines served by Icecast at `http://<host>:8000/<slug>.mp3`
  (or the configured `tuneInBaseUrl`). Up to 200 pool tracks are cached locally and handed to
  Liquidsoap with `#EXTINF` titles; ICY `StreamTitle` comes from Liquidsoap, and the server polls
  the mount every 3s (Icecast admin stats, ICY fallback) so `/nowplaying` reflects the track actually on air. In-stream metadata is only delivered to clients that send Icy-MetaData: 1; browsers rely on /nowplaying.
- In-page web playback uses the same-origin `/api/stations/:id/stream/live` proxy; tune-in links
  and M3U/OpenSubsonic use the direct public mount URL.
- Pool cache TTL: 5 minutes (`Scheduler`); invalidated on station patch/delete.
