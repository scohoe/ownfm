# web/

Built-in web player (landed in **M3**): React/Vite SPA.

Station tiles with artwork, a create/edit station wizard (genre presets auto-built
from library metadata + custom rules editor with weights), now-playing screen,
per-station play history, connection setup (incl. Plex OAuth), and pool-size/
repeat-window warnings surfaced in the UI.

## Dev

```bash
cd web
npm install
npm run typecheck   # tsc --noEmit
npm run build       # tsc -b && vite build
npm run dev         # vite
npm run preview
```

## Key files

- `src/main.tsx`, `src/App.tsx` — entry + routing
- `src/api.ts` — API client (Bearer token from localStorage)
- `src/pages/*` — Login, Stations, StationNew, StationDetail, Connections, Resources
- `src/components/*` — shared components (e.g. ResourceMonitor)
- `src/toast.tsx`, `src/styles.css`

## Docs

- API: [docs/api.md](../docs/api.md)
- Top-level [README.md](../README.md)
