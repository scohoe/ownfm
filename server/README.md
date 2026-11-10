# server/

OwnFM backend (land from **M1**): TypeScript/Node (Fastify), SQLite.

Responsibilities:

- **Connectors** — Subsonic/OpenSubsonic (M1), Jellyfin (M4), Plex with plex.tv OAuth (M4), Emby (M7). Each normalizes to the shared `Track` model.
- **Scheduler** — station rules → endless personal queue / broadcast playlists; no-repeat windows, artist separation, weights, pool-size guardrail.
- **API** — station CRUD, `/api/stations/:id/personal` endless queue, `/rest/*` OpenSubsonic subset (M5), M3U export.

The scheduler reads live through connectors — no media copying; newly added
library tracks are immediately available.
