# server/

OwnFM backend (landed in **M1**): TypeScript/Node (Fastify), SQLite.

Responsibilities:

- **Connectors** — Subsonic/OpenSubsonic, Jellyfin, and Plex with plex.tv OAuth
  normalize to the shared `Track` model. Emby is reserved but not implemented.
- **Scheduler** — station rules → endless personal queue / broadcast playlists; no-repeat windows, artist separation, weights, pool-size guardrail.
- **API** — station CRUD, `/api/stations/:id/personal` endless queue, `/rest/*` OpenSubsonic subset (M5), M3U export.

The scheduler reads live through connectors rather than duplicating the full
library. Broadcast mode keeps a bounded persistent cache of up to 200 tracks per
station for Liquidsoap.

## Dev

```bash
cd server
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest
npm run dev         # tsx watch src/index.ts
npm run build       # tsc
```

## Key files

- `src/index.ts` — entrypoint
- `src/app.ts` — Fastify app factory (`buildApp`)
- `src/config.ts` — env config
- `src/db.ts` — SQLite schema
- `src/auth.ts` — JWT authentication and admin authorization
- `src/services/loginRateLimit.ts` — process-local API/OpenSubsonic login throttle
- `src/connections/credentialCrypto.ts` — AES-256-GCM credential encryption
- `src/connectors/*` — media-server connectors
- `src/stations/*` — service, schema, scheduler, presets, rule resolver
- `src/broadcast/*` — broadcast service (playlists, Liquidsoap config)
- `src/connections/*` — connection service
- `src/rest/routes.ts` — OpenSubsonic subset

## Docs

- API: [docs/api.md](../docs/api.md)
- Schema: [docs/schema.md](../docs/schema.md)
- Setup: [docs/testing-working-model.md](../docs/testing-working-model.md)
