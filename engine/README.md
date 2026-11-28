# engine/

Broadcast engine assets (**M2**): Liquidsoap + Icecast.

## Files

- `icecast.xml` — read-only Icecast template rendered at container startup.
- `icecast-entrypoint.sh` — XML-escapes runtime credentials and starts Icecast as
  its non-root service account without logging secrets.
- `radio.liq` — default single-station Liquidsoap config. Reads `/playlists/station.m3u` and broadcasts to mount `/station.mp3`.
- `rebuild-liq.sh` — legacy manual generator for multiple stations from `/playlists/stations.json` (`[{ "slug": "rock-radio" }]`). The server is the canonical runtime generator.
- `supervise.sh` — Liquidsoap supervisor that watches `radio.liq` mtime, restarts on change, and forwards termination signals.
- `Dockerfile.icecast` / `Dockerfile.liquidsoap` — self-contained sidecar images
  with the assets above baked in.

Compose builds local `ownfm-icecast:dev` / `ownfm-liquidsoap:dev` images by default.
Releases publish `ghcr.io/scohoe/ownfm-icecast` and `ownfm-liquidsoap` for
AMD64/ARM64; `docker-compose.release.yml` pulls them without any host bind mounts.
Both Dockerfiles pin their upstream base images by digest. Set
`ICECAST_SOURCE_PASSWORD` to a non-default value; generated Liquidsoap scripts
read it from the environment rather than embedding it.

## How it fits together

1. The OwnFM **server** resolves a broadcast station's pool, writes a `.m3u` of
   media-server stream URLs into the shared `ownfm_playlists` volume (one file
   per station: `<slug>.m3u`), and also writes `stations.json` listing broadcast
   stations. It also regenerates `/playlists/radio.liq` (one mount per station).
2. **Liquidsoap** reads those playlist files (reloading on change) and broadcasts
   each to its Icecast mount.
3. **Icecast** serves `http://host:8000/<slug>.mp3`.

## Multi-station

After adding/removing active broadcast stations the server regenerates `radio.liq`
automatically; the supervisor restarts Liquidsoap on mtime change. No manual
rebuild is needed. `rebuild-liq.sh` remains available for legacy/manual workflows
outside the container and defaults to `/playlists/radio.liq`.

## Notes

- Media-server stream URLs must be reachable from the `liquidsoap` container
  (put both on the same Docker network, or point at a host-reachable URL).
- Subsonic stream URLs carry auth in the query string, so Liquidsoap can fetch
  them without extra headers.
- Top-of-hour idents / AI voice are reserved hooks (off by default) — see
  `introIdents` in the station rules schema.
- Liquidsoap 2.4.6: `crossfade`/`fallback` params (`start_next`, `track_sensitive`)
  unavailable; configs use `mksafe()`.

## Docs

- Top-level [README.md](../README.md)
- Setup: [docs/testing-working-model.md](../docs/testing-working-model.md)
