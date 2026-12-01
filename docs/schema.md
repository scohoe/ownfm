---
title: "Shared data model"
description: "The cross-platform StationRules and Track contract."
sidebar_label: "Data model"
sidebar_position: 2
---

# OwnFM — Shared Data Model (cross-platform contract)

> Canonical definition of the types shared between the **server** (TypeScript) and
> the **Android app** (Kotlin). Any change MUST update this doc **and** both
> implementations in the same PR. See `CONTRIBUTING.md` §"Contract rules".

Source of truth in code:

- Server: `server/src/connectors/types.ts` (types) + `server/src/stations/schema.ts` (zod validation).
- Android: `android/app/src/...` Kotlin data classes (M6b — keep in sync).

---

## Connection

```ts
Connection {
  id: string;            // uuid
  type: ConnectionType;  // "subsonic" | "jellyfin" | "plex" | "emby" (reserved)
  name: string;
  baseUrl: string;       // e.g. http://navidrome:4533
  auth: ConnectionAuth;
  libraryIds: string[];  // persisted library/section ids; not currently used by connectors
  lastSync: string | null; // ISO timestamp
  createdAt: string;
  updatedAt: string;
}

ConnectionAuth {
  username?: string;     // subsonic
  password?: string;     // subsonic credential (may be hex-encoded for API auth)
  token?: string;        // subsonic token auth / jellyfin api key
  plexToken?: string;    // plex
  userId?: string;       // jellyfin/emby
}

ConnectionType = "subsonic" | "jellyfin" | "plex" | "emby" // Emby reserved, not implemented
```

## Track (normalized)

```ts
Track {
  connId: string;        // owning connection id
  id: string;            // server-side track id
  key: string;           // "${connId}:${id}" — unique key used by scheduler
  artist: string;
  album: string;
  title: string;
  genre: string;
  year: number | null;
  durationSec: number;
  coverUrl: string | null;
  playUrl: string;       // direct stream URL (may be proxied)
  playCount: number;
  rating: number | null; // 0..5 or null
  weight?: number;       // selection weight, default 1
  // extended metadata for rule filtering
  bitrate?: number | null;
  format?: string | null;
  favorite?: boolean;
  addedAt?: string | null;      // ISO
  lastPlayedAt?: string | null; // ISO
}
```

## Library metadata

```ts
Genre { name: string; albumCount: number; songCount: number; }
PlaylistRef { id: string; name: string; trackCount: number; }
LibraryMeta { genres: Genre[]; decades: number[]; playlists: PlaylistRef[]; }
```

`decades` are the distinct decades present (e.g. `[1970, 1980, …]`), derived from track years.

## Rule types

```ts
RuleType =
  "genre" |
  "artist" |
  "album" |
  "track" |
  "decade" |
  "year" |
  "yearRange" |
  "playlist" |
  "all" |
  "bitrate" |
  "format" |
  "rating" |
  "playCount" |
  "favorites" |
  "recentlyAdded" |
  "recentlyPlayed";
```

## RuleSpec

```ts
RuleSpec {
  type: RuleType;
  value: string;          // genre/artist/decade/playlist id/"*" for all
  weight: number;         // >= 0.1, selection weight
  min?: number | null;    // range lower bound
  max?: number | null;    // range upper bound
  op?: "eq" | "gte" | "lte" | "gt" | "lt" | "between" | "contains"; // reserved; connectors currently use min/max
  limit?: number;         // per-rule track cap (int >= 0)
  cap?: number;           // alias for limit
  days?: number;          // recency window in days
}
```

## RuleGroup

```ts
RuleGroup {
  id?: string;
  mode: "and" | "or";     // how rules in the group combine (default "or")
  rules: RuleSpec[];
  weight?: number;        // group weight multiplier (>= 0.1)
  limit?: number;         // group track cap
  cap?: number;           // alias for limit
}
```

## StationRules

```ts
StationRules {
  include: RuleSpec[];    // flat list used when groups is empty; combine mode comes from groupCombine/aliases
  exclude: RuleSpec[];
  groups?: RuleGroup[];   // when present & non-empty, used instead of `include`
  groupCombine?: "and" | "or"; // how top-level groups (or flat includes) combine (default "or")
  includeMode?: "and" | "or";  // alias for groupCombine
  combine?: "and" | "or";      // alias for groupCombine
  artistSeparation: number;     // 0..20, recent picks that must not share an artist
  noRepeatHours: number;       // 0..168, hours a track won't repeat
  crossfadeSec: number;         // 0..30
  dayparting?: { hours: number[]; overrides: Partial<StationRules> }[];  // reserved (M7)
  introIdents?: string[];      // reserved hook ids (off by default)
}
```

**Combination semantics:**

- Within a `RuleGroup`, `mode` decides AND vs OR of its rules.
- Top-level: if `groups` is present and non-empty, groups are combined per
  `groupCombine`. Otherwise the flat `include` list forms one group whose mode is
  `groupCombine` / `includeMode` / `combine` (default `or`).
- `exclude` rules remove matching tracks from the resolved pool.

## Station

```ts
Station {
  id: string;            // uuid
  name: string;          // 1..120 chars
  mode: StationMode;     // "broadcast" | "personal" | "both"
  description: string;   // <= 500
  artwork: string | null; // URL
  rules: StationRules;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
StationMode = "broadcast" | "personal" | "both"
```

## Pool info (scheduler)

```ts
PoolInfo {
  poolSize: number;       // number of tracks in the resolved pool
  noRepeatCap: number;    // max noRepeatHours the pool can actually support
  tracksPerHour: number;  // estimated play rate
  warning: string | null; // human-readable guardrail warning (or null)
}
```

## Connector interface (server)

```ts
Connector {
  type: ConnectionType;
  test(): Promise<{ ok: boolean; serverVersion?: string; error?: string }>;
  getLibraryMeta(): Promise<LibraryMeta>;
  resolvePool(rules: StationRules): Promise<Track[]>;
  resolveRule?(rule: RuleSpec): Promise<Track[]>;
  streamUrl(track: Track): string;
}
```

## Validation (zod)

Server validates station/connection payloads with zod schemas in
`server/src/stations/schema.ts`:

- `RuleSpecSchema`, `RuleGroupSchema`, `StationRulesSchema`
- `CreateStationSchema`, `PatchStationSchema`
- `CreateConnectionSchema`, `PatchConnectionSchema`

`normalizeRules(raw)` is the canonical normalization entry point (handles `cap`/`limit`
aliases, default values, and the `groupCombine`/`includeMode`/`combine` aliases).

## Persistence (SQLite)

Tables:

- `connections` — stored connections (auth JSON).
- `stations` — station rows (rules JSON).
- `play_history` — per (station, listener) played track keys + timestamps, used for no-repeat.
- `users` — local accounts (id, username unique, password_hash scrypt, role admin/user, timestamps).
- `settings` — key/value JSON settings (stream quality, player options). Keys: `stream`, `player`.

See `server/src/db.ts` for the exact schema.

## Notes for Android (Kotlin)

- Kotlin data classes should mirror these types field-for-field where possible.
- `StationRules` aliases (`cap`/`limit`, `includeMode`/`combine`/`groupCombine`) must be
  handled identically (normalize on parse).
- An in-memory standalone scheduler scaffold mirrors some `Scheduler.next()`
  semantics, but it is not wired into the Android UI or playback service yet.
- The Android `Station` model (see `android/.../data/Models.kt`) is currently a subset
  of the server `Station` (id, name, mode, description, rules, active); createdAt/
  updatedAt/artwork are not yet consumed by the app. Extend when needed.
- Android models include `weight` on `Track` and `cap`/`limit` aliases on rule types,
  matching the server.
