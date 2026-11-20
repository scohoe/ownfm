# OwnFM — Database schema (SQLite)

Database file: `DATABASE_PATH` (default `/data/ownfm.sqlite`). Opened with
`node:sqlite` (`DatabaseSync`), WAL mode, foreign keys on.

## Tables

### `connections`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | uuid |
| `type` | TEXT NOT NULL | subsonic / jellyfin / plex / emby |
| `name` | TEXT NOT NULL | display name |
| `base_url` | TEXT NOT NULL | media-server base URL |
| `auth_json` | TEXT NOT NULL | serialized `ConnectionAuth` |
| `library_ids` | TEXT NOT NULL | JSON array of library/section ids (default `[]`) |
| `last_sync` | TEXT | ISO timestamp of last `getLibraryMeta` |
| `created_at` | TEXT NOT NULL | ISO |
| `updated_at` | TEXT NOT NULL | ISO |

### `stations`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | uuid |
| `name` | TEXT NOT NULL | 1–120 chars |
| `mode` | TEXT NOT NULL | broadcast / personal / both (default both) |
| `description` | TEXT NOT NULL | <= 500 (default empty) |
| `artwork` | TEXT | URL or null |
| `rules_json` | TEXT NOT NULL | serialized `StationRules` |
| `active` | INTEGER NOT NULL | 0/1 (default 1) |
| `created_for_user` | TEXT | reserved (per-user stations) |
| `created_at` | TEXT NOT NULL | ISO |
| `updated_at` | TEXT NOT NULL | ISO |

### `play_history`
| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `station_id` | TEXT NOT NULL | |
| `listener_id` | TEXT NOT NULL | user id or "anon" |
| `track_key` | TEXT NOT NULL | `${connId}:${trackId}` |
| `played_at` | TEXT NOT NULL | ISO |

Index: `idx_play_history_station_listener` on `(station_id, listener_id, played_at)`.

## Notes

- No `users` table in M1; auth is via env admin or JWT with a single admin
  identity. Per-user accounts are a future enhancement.
- `node:sqlite` is experimental but stable on Node ≥ 22.5.
- Back up by copying the DB file while the server is stopped, or use SQLite
  `.backup`.
- WAL mode means `-wal`/`-shm` sidecar files exist alongside the DB; back up
  all three or checkpoint first.
