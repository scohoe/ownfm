# Testing the OwnFM working model

This guide walks through running the full OwnFM stack and verifying both
**broadcast** (shared Icecast stream) and **personal** (endless per-listener) modes
against a real media server.

## 1. Prerequisites

- Docker + Docker Compose v2.
- A music server reachable from the Docker host:
  - **Navidrome / any Subsonic** (easiest), or
  - **Jellyfin**, or
  - **Plex** (with a reachable server URL + token).
- At least a handful of tracks in the server's library.

## 2. Start the stack

```bash
cd ownfm
cp .env.example .env
# Replace the admin password, JWT/proxy/encryption keys, and Icecast passwords.
docker compose up -d --build
```

Services:

- OwnFM API + web UI: `http://<host>:4550`
- Icecast (broadcast mounts): `http://<host>:8000`
- Liquidsoap reads playlists from the shared `ownfm_playlists` volume.

Verify:

```bash
curl http://<host>:4550/healthz          # {"ok":true,"openMode":false,...}
curl -s http://<host>:8000/ | head       # Icecast status page
```

Open the web UI at `http://<host>:4550`.

## 3. Connect a media server

In the UI → **Connections → Add media server** (or Plex "Connect with Plex").

- Subsonic/Navidrome: type `Subsonic`, base URL `http://<navidrome>:4533`, username/password.
- Jellyfin: type `Jellyfin`, base URL `http://<jf>:8096`, username/password.
- Plex: use "Connect with Plex" (PIN flow) or paste a token.

> **Important:** the base URL must be reachable from inside the OwnFM container.
> `http://localhost:...` refers to the container itself, not your host. Use the
> host's LAN IP or `http://host.docker.internal:<port>`.

Click **Test** (should report OK) then **Load library** to confirm genres/decades/playlists.

## 4. Create a station

**Stations → + New station**:

- Name it (e.g. "Rock Radio").
- Mode: **Both** (broadcast + personal) to test both.
- Include rules: e.g. Genre = Rock (weight 1). Add more rules/weights as desired.
- Watch the pool-size / no-repeat warning under the station after creation.

Open the station page:

- **Pool** line shows track count, tracks/hour, no-repeat cap, and any warning.
- **Broadcast stream** URL is shown (e.g. `http://host:8000/rock-radio.mp3`).
- **Personal** player: press play, use Next; tracks should not repeat within the window.

## 5. Verify broadcast (shared timeline)

```bash
# Two independent clients should hear the same audio at the same time
curl -s -o /tmp/a.mp3 --max-time 8 http://<host>:8000/rock-radio.mp3
curl -s -o /tmp/b.mp3 --max-time 8 http://<host>:8000/rock-radio.mp3
# Compare (allow for buffering offsets): both should be non-empty audio/mpeg
file /tmp/a.mp3 /tmp/b.mp3
```

Open the stream in VLC, a browser, Sonos, or a hardware internet radio — all should
tune in. The **Refresh playlist** button regenerates the track list immediately.

## 6. Register broadcasts in existing apps (M5)

See `docs/m3u-tuner.md`:

- Jellyfin/Plex: add the M3U tuner URL `http://<host>:4550/api/stations/<id>/m3u`.
- Subsonic apps: point at `http://<host>:4550` — broadcast stations appear under
  **Internet Radio**.

## 7. Troubleshooting

- **Empty pool / "Pool is empty"**: widen the include rules or check the connection's
  **Load library** output. Verify the media server is reachable from the container
  (`docker compose exec server wget -qO- <server-url>`).
- **Broadcast silence**: ensure the server can reach the media server and that
  Liquidsoap can read the shared cache. Remote fallback URLs use the OwnFM proxy,
  so Liquidsoap must also reach `SERVER_INTERNAL_URL`; direct media-server access
  from Liquidsoap is needed only in no-cache mode.
- **401 on /rest**: pass the configured `ADMIN_USER` and `ADMIN_PASSWORD` in the
  Subsonic client. Open mode is available only outside production.
- **Container won't start**: check `docker compose logs server`. Production
  requires non-placeholder admin, JWT, broadcast-proxy, credential-encryption,
  and Icecast credentials.
- **Authenticated M3U tuner**: Plex/Jellyfin cannot attach a Bearer header. Use a
  trusted reverse proxy or register the raw public Icecast URL; see
  `docs/m3u-tuner.md`.

## 8. Tear down

```bash
docker compose down          # keep data
docker compose down -v       # also remove volumes
```

## Automated baseline (2026-11-29)

The following checks passed during the project-status review:

- `npm run typecheck` — server and web.
- `npm test` — 12 server test files, 157 tests.
- `npm run build` — server and production web bundle.
- `npm run docs:typecheck` and `npm run docs:build`.
- `npm run release:check`.
- Both development and standalone release Compose configurations validate.
- Android Gradle lint passes.

These automated checks do not prove live media-server or external-client
behavior. Before release, also run:

```bash
docker compose build
bash scripts/smoke-container.sh ownfm-server:dev
bash scripts/smoke-stack.sh docker-compose.yml local
```

Then repeat the broadcast/personal walkthrough above against a real media server
and record any client-specific differences.

## Current remaining work

Android connected mode and ICY now-playing metadata are implemented. Android
standalone mode and the remaining M7 features are still in progress. See
[`status.md`](status.md) and [`todo.md`](todo.md) for the current roadmap.
