# web/

Built-in web player: React 18, React Router, and Vite.

## Implemented UI

- Login, connection setup (including Plex PIN flow), station list, station
  creation/editing/detail, main Player, Resources, and Settings/user management.
- Station search/filter/sort, deterministic gradient station avatars, and live
  now-playing summaries with track artwork.
- Preset gallery with search/category filters and library-derived genre/playlist
  presets.
- Flat include/exclude rule editor with weights, top-level AND/OR, caps, and live
  pool preview. The API supports nested groups, but the editor does not preserve
  them on edit.
- Broadcast and personal playback, pool-health warnings, sample/pool tracks, and
  broadcast refresh. There is no play-history API/UI yet.
- Persisted station-detail section ordering, six themes, Media Session metadata,
  artwork backgrounds, and global stream/player settings.
- Resource/status monitoring with 10-second polling.

## Current client limitations

- The main Player loads admin-only `/api/settings`, so non-admin users cannot
  open it yet.
- It fetches 12 personal tracks and does not request another batch. StationDetail
  has more complete personal queue loading.
- `both` mode renders broadcast controls in the main Player rather than personal
  controls.
- There are no automated web UI tests in the current tree.

## Dev

```bash
cd web
npm install
npm run typecheck
npm run build
npm run dev
npm run preview
```

## Key files

- `src/main.tsx`, `src/App.tsx` — entry and routing
- `src/api.ts` — API client (Bearer token from localStorage)
- `src/pages/*` — Login, Stations, StationNew, StationDetail, Player,
  Connections, Resources, Settings
- `src/components/*` — shared components such as ResourceMonitor
- `src/theme.ts`, `src/styles.css`, `src/toast.tsx`

## Docs

- [HTTP API](../docs/api.md)
- [Station rules](../docs/station-rules.md)
- [Project status](../docs/status.md)
- [Top-level README](../README.md)
