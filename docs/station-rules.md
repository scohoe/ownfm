---
title: "Station rules"
description: "Build stations with include and exclude rules, weights, and caps."
sidebar_label: "Station rules"
sidebar_position: 1
---

# OwnFM — Station rules authoring guide

Stations are defined by `StationRules` (see [schema.md](schema.md)). This guide
shows how to build effective rules.

## Contents

- [Basic structure](#basic-structure)
- [Rule types](#rule-types)
- [Combining rules](#combining-rules)
- [Weights](#weights)
- [Group caps](#group-caps)
- [Pool-size guardrail](#pool-size-guardrail)
- [Presets](#presets)
- [Preview before saving](#preview-before-saving)
- [Tips](#tips)

## Basic structure

```json
{
  "include": [{ "type": "genre", "value": "Rock", "weight": 1 }],
  "exclude": [],
  "artistSeparation": 3,
  "noRepeatHours": 4,
  "crossfadeSec": 2
}
```

- `include`: tracks matching any (or all, see combine) rule are candidates.
- `exclude`: removes matching tracks from the pool.
- `artistSeparation`: avoid repeating an artist within the last N picks.
- `noRepeatHours`: a track won't repeat within this window (auto-capped by pool size).
- `crossfadeSec`: reserved for engine crossfade (M7).

## Rule types

| Type             | Value              | Notes                                      |
| ---------------- | ------------------ | ------------------------------------------ |
| `genre`          | genre name         | case-insensitive match against track genre |
| `artist`         | artist name        |                                            |
| `album`          | album name         |                                            |
| `track`          | track title        |                                            |
| `decade`         | e.g. `1980`        | tracks whose year is in that decade        |
| `year`           | e.g. `1995`        | exact year (use `op`/min/max)              |
| `yearRange`      | `1990-1999`        | set `min`/`max`                            |
| `playlist`       | playlist id        | from `GET /api/connections/:id/meta`       |
| `all`            | `*`                | everything in the library                  |
| `bitrate`        | e.g. `256`         | use `min` for `>=`                         |
| `format`         | e.g. `mp3`, `flac` |                                            |
| `rating`         | e.g. `4`           | use `min`/`op`                             |
| `playCount`      | e.g. `0-5`         | use `min`/`max`                            |
| `favorites`      | `*`                | starred/favorite tracks                    |
| `recentlyAdded`  | days               | set `days` (e.g. 30)                       |
| `recentlyPlayed` | days               | set `days`                                 |

Range-style rules currently use `min` and `max`. The `op` field is validated and
reserved for future connector support, but connectors do not apply its documented
operators yet. `limit`/`cap` caps how many tracks a single rule contributes.

## Combining rules

### Flat include (default OR)

```json
{
  "include": [
    { "type": "genre", "value": "Rock", "weight": 1 },
    { "type": "genre", "value": "Pop", "weight": 1 }
  ]
}
```

Union of Rock and Pop tracks.

### AND within a group

The API supports nested `groups` with `mode: "and"` to require all rules. The
current web editor authors flat include/exclude rules with top-level AND/OR and
does not preserve nested groups when editing an existing station:

```json
{
  "groups": [
    {
      "mode": "and",
      "rules": [
        { "type": "genre", "value": "Rock", "weight": 1 },
        {
          "type": "yearRange",
          "value": "1960-1989",
          "min": 1960,
          "max": 1989,
          "weight": 1
        }
      ]
    }
  ],
  "groupCombine": "or"
}
```

Classic Rock = Rock AND 60s–80s.

### Top-level combine

`groupCombine` (aliases `includeMode`, `combine`) controls how top-level groups
(or the flat include list) combine: `"or"` (union, default) or `"and"`
(intersection).

### Excluding

```json
{
  "include": [{ "type": "all", "value": "*", "weight": 1 }],
  "exclude": [{ "type": "genre", "value": "Podcast", "weight": 1 }]
}
```

## Weights

Each rule has a `weight` (>= 0.1). During selection, candidates are weighted:
a track matching multiple rules accumulates weight. Use weights to bias a mix,
e.g. 70% Rock / 30% Pop by setting weights 7 and 3 (or 0.7/0.3).

## Group caps

`limit`/`cap` on a `RuleGroup` caps how many tracks that group contributes to
the pool (useful for "max 20 jazz tracks in a mix").

## Pool-size guardrail

The scheduler computes `PoolInfo`:

- `poolSize`: number of resolved tracks.
- `tracksPerHour`: estimated play rate.
- `noRepeatCap`: max no-repeat hours the pool can support.
- `warning`: human-readable if the pool is too small.

If `noRepeatHours` exceeds what the pool can support, it is auto-capped and a
warning is returned. The web UI and `/api/stations/:id/resolve` surface this.

**Rule of thumb:** pool size should be at least `noRepeatHours × tracksPerHour`.
For a 4-hour window at ~15 tracks/hour, you need ~60 tracks.

## Presets

`GET /api/stations/presets` returns built-in presets (Essentials, Rock, Pop,
Urban, Electronic, Mellow, Mixes). Create from one:

```bash
curl -X POST /api/stations/from-preset -H "Authorization: Bearer $T" \
  -d '{"presetId":"classic-rock","name":"My Classic Rock"}'
```

Presets are a starting point; edit rules afterward.

## Preview before saving

```bash
curl -X POST /api/stations/preview -H "Authorization: Bearer $T" \
  -d '{"rules":{...},"connectionIds":["conn-id"]}'
```

Returns pool info + a 10-track sample without creating a station.

## Tips

- Start with a preset, then refine.
- Use `all` + `exclude` for "everything except X".
- Combine `recentlyAdded` with a genre for "new rock".
- Keep `artistSeparation` at 3 or lower for small pools to avoid empty queues.
- Use `/api/stations/:id/resolve` after edits to check pool health.
- Broadcast stations cache up to 200 pool tracks locally for Liquidsoap; keep
  pools reasonably sized and monitor disk usage.
