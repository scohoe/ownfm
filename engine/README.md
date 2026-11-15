# engine/

Broadcast engine assets (**M2**): Liquidsoap + Icecast.

## Files

- `icecast.xml` — Icecast server config (source password `hackme` by default; override via `ICECAST_SOURCE_PASSWORD`).
- `radio.liq` — default single-station Liquidsoap config. Reads `/playlists/station.m3u` and broadcasts to mount `/station.mp3`.
- `rebuild-liq.sh` — regenerate `radio.liq` for multiple stations from `/playlists/stations.json` (`[{ "slug": "rock-radio" }]`).
- `supervise.sh` — Liquidsoap supervisor that watches `radio.liq` mtime and restarts Liquidsoap on change (auto-mount new stations).

## How it fits together

1. The OwnFM **server** resolves a broadcast station's pool, writes a `.m3u` of
   media-server stream URLs into the shared `ownfm_playlists` volume (one file
   per station: `<slug>.m3u`), and also writes `stations.json` listing broadcast
   stations. It also regenerates `/playlists/radio.liq` (one mount per station).
2. **Liquidsoap** reads those playlist files (reloading on change) and broadcasts
   each to its Icecast mount.
3. **Icecast** serves `http://host:8000/<slug>.mp3`.

## Multi-station

After adding/removing broadcast stations the server regenerates `radio.liq`
automatically; the supervisor restarts Liquidsoap on mtime change. Manual:

```
docker compose exec liquidsoap sh -c 'engine/rebuild-liq.sh /playlists/stations.json /radio.liq'
docker compose restart liquidsoap
```

## Notes

- Media-server stream URLs must be reachable from the `liquidsoap` container
  (put both on the same Docker network, or point at a host-reachable URL).
- Subsonic stream URLs carry auth in the query string, so Liquidsoap can fetch
  them without extra headers.
- Top-of-hour idents / AI voice are reserved hooks (off by default) — see
  `introIdents` in the station rules schema.
- Liquidsoap 2.5.x: `crossfade`/`fallback` params (`start_next`, `track_sensitive`)
  unavailable; configs use `mksafe()`.

## Docs

- Top-level [README.md](../README.md)
- Setup: [docs/testing-working-model.md](../docs/testing-working-model.md)
