# OwnFM — API Reference

Base URL: `http://<host>:4550`. All `/api/*` routes require a Bearer token
except in open mode (empty `ADMIN_PASSWORD`), where `/api/auth/login` still
returns a token but routes are effectively open.

Auth header: `Authorization: Bearer <token>`.

## Auth

### `POST /api/auth/login`
Body: `{ "username": string, "password": string }`.
Returns: `{ token, openMode }`. In open mode any/empty credentials yield a dev token.

### Health / status
- `GET /healthz` → `{ ok, openMode }`
- `GET /api/metrics` (and aliases `/api/resource-usage`, `/api/resources`, `/api/status`, `/api/resource`, `/api/usage`, `/api/monitor`, `/api/resource-monitor`) → resource metrics `{ ok, openMode, uptimeSec, memory, cpu, app, timestamp }`.

## Connections

- `GET /api/connections` → `Connection[]`
- `GET /api/connections/:id` → `Connection`
- `POST /api/connections` body `CreateConnection` → `Connection` (201)
- `PATCH /api/connections/:id` body partial → `Connection`
- `DELETE /api/connections/:id` → 204
- `POST /api/connections/:id/test` → `{ ok, serverVersion?, error? }`
- `GET /api/connections/:id/meta` → `LibraryMeta` (genres, decades, playlists). Touches lastSync.
- `POST /api/connections/plex/pin` → `{ id, code, clientId, authUrl }` (Plex OAuth PIN flow)
- `GET /api/connections/plex/pin/:id` → `{ id, claimed, authToken }`

### CreateConnection body
```json
{
  "type": "subsonic" | "jellyfin" | "plex" | "emby",
  "name": "string",
  "baseUrl": "https://...",
  "auth": { "username", "password", "token", "plexToken" },
  "libraryIds": ["..."]
}
```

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
- `GET /api/stations/:id/stream/live` → proxied Icecast MP3 (browser-playable)
- `POST /api/stations/:id/broadcast/refresh` → `{ slug, trackCount, path }`
- `GET /api/stations/:id/m3u` → M3U playlist (broadcast mount URL or personal pool URLs)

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

- `GET /api/proxy/stream?url=<media-server stream url>` → streams bytes. Origin validated against known connections.

## OpenSubsonic subset (`/rest/*`)

Standard Subsonic-style responses wrapped in `{ "subsonic-response": { status, version, ... } }`.

- `GET /rest/ping` → `{ serverVersion }`
- `GET /rest/getLicense` → `{ license: { valid: true } }`
- `GET /rest/getInternetRadioStations` → `{ internetRadioStations: { internetRadioStation: [{ id, name, streamUrl, ... }] } }` (broadcast stations only)
- `GET /rest/getPlaylists` → stations as playlists
- `GET /rest/getPlaylist?id=<stationId>` → `{ playlist: { id, name, songCount, entry: [...] } }`
- `GET /rest/stream?id=<base64url track key>` → 501 (not implemented in M5; use internet radio stations)
- `GET /rest/getCoverArt` → 404 (not implemented in M5)

Auth: in non-open mode, pass `?u=<admin>&p=<password>` (plain or hex-encoded). Stations appear under **Internet Radio** in Subsonic clients.

## Errors

Errors are JSON `{ "error": string | object }` with appropriate HTTP status codes (400 validation, 401 auth, 404 not found, 501 not implemented, 502 upstream).

## Notes

- Personal queue is per-listener and persisted in `play_history` for no-repeat across sessions.
- Broadcast stations are shared timelines served by Icecast at `http://<host>:8000/<slug>.mp3`.
- Pool cache TTL: 5 minutes (`Scheduler`); invalidated on station patch/delete.
