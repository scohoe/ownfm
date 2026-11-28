---
title: "Database schema"
description: "SQLite tables, indexes, and storage behavior."
sidebar_label: "Database schema"
sidebar_position: 3
---

# OwnFM — Database schema (SQLite)

Database file: `DATABASE_PATH` (default `/data/ownfm.sqlite`). Opened with
`node:sqlite` (`DatabaseSync`), WAL mode, foreign keys on.

## Tables

### `connections`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | uuid |
| `type` | TEXT NOT NULL | subsonic / jellyfin / plex / emby (reserved) |
| `name` | TEXT NOT NULL | display name |
| `base_url` | TEXT NOT NULL | media-server base URL |
| `auth_json` | TEXT NOT NULL | AES-256-GCM encrypted `ConnectionAuth` in production; versioned legacy plaintext supported for migration/dev |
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
| `description` | TEXT NOT NULL | at most 500 chars (default empty) |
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

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | uuid |
| `username` | TEXT NOT NULL UNIQUE | login name |
| `password_hash` | TEXT NOT NULL | scrypt hash with per-password salt |
| `role` | TEXT NOT NULL | admin / user (default user) |
| `created_at` | TEXT NOT NULL | ISO |
| `updated_at` | TEXT NOT NULL | ISO |

### `settings`

| Column | Type | Notes |
|---|---|---|
| `key` | TEXT PK | `stream` or `player` |
| `value` | TEXT NOT NULL | serialized JSON settings |
| `updated_at` | TEXT NOT NULL | ISO |

## Notes

- Local user accounts are supported alongside the legacy environment admin.
  Passwords are stored as salted scrypt hashes, never plaintext.
- `node:sqlite` is experimental but stable on Node ≥ 22.5.
- Back up by copying the DB file while the server is stopped, or use SQLite
  `.backup`.
- WAL mode means `-wal`/`-shm` sidecar files exist alongside the DB; back up
  all three or checkpoint first.
