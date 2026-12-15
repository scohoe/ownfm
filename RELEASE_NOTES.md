# OwnFM v0.1.1 — public preview patch

OwnFM turns your Navidrome/Subsonic, Jellyfin, or Plex library into 24/7 radio
stations you create yourself. This patch release follows the `v0.1.0` public
preview (2026-12-03): broadcast and personal modes, the web player, and Android
connected mode are available.

> This is a preview release, not a "1.0 stable" claim. See
> [Project status](docs/status.md) for the capability matrix and known gaps.

## What changed since 0.1.0

No application-code changes. This release corrects the packaging and
documentation that shipped with `0.1.0`:

- **Docker `latest` tag fixed** — the release workflow no longer publishes
  `latest` for `0.x` releases (the `0.1.0` images briefly carried one).
  Reserve `latest` for stable `1.x`+ releases; pin `0.1.1` explicitly.
- **Download URLs corrected** — the example environment is published as
  `default.env.example` (GitHub renames dotfile release assets); the commands
  below use the correct name.
- **Documentation synced** — README, project status, deployment guide, and
  landing page now reflect the published state (public repository and GHCR
  packages, `v0.1.0` shipped 2026-12-03).

Highlights carried over from `0.1.0`:

- **Multi-backend connectors** — Subsonic/OpenSubsonic (Navidrome and compatible
  servers), Jellyfin, and Plex with plex.tv OAuth.
- **User-created stations** — genre presets and a weighted rules editor with
  top-level AND/OR, exclusions, and caps.
- **Two playback modes** — shared Icecast MP3 broadcasts for any radio client,
  and server-backed personal queues with no-repeat and artist separation.
- **Built-in web player** — station management, now-playing, pool-health
  warnings, six themes, settings/user management, and resource monitoring.
- **Android connected mode** — phone and Android TV client with station
  browsing, single-stream playback, and Google Cast controls.
- **OpenSubsonic subset and M3U tuner links** — register stations in Feishin,
  Ultrasonic, Amperfy, Plex, or Jellyfin.
- **Self-contained Docker stack** — API + web UI, Icecast, and Liquidsoap
  sidecars for AMD64 and ARM64, with no host bind mounts in release deployments.

## Images

Published by the release workflow on this tag:

- `ghcr.io/scohoe/ownfm:0.1.1` — API + built web UI
- `ghcr.io/scohoe/ownfm-icecast:0.1.1` — Icecast with OwnFM configuration
- `ghcr.io/scohoe/ownfm-liquidsoap:0.1.1` — Liquidsoap supervisor

Start from the standalone Compose file and example environment attached to this
release:

```bash
curl -fLO https://github.com/scohoe/ownfm/releases/download/v0.1.1/docker-compose.release.yml
curl -fLo .env.example https://github.com/scohoe/ownfm/releases/download/v0.1.1/default.env.example
cp .env.example .env
# Replace every required secret before starting.
docker compose -f docker-compose.release.yml up -d
```

To build from source instead, follow the [Quick start](README.md#quick-start-docker)
and the [Deployment guide](docs/deployment.md).

## Security notice

The production container refuses to start with open mode or placeholder
secrets. Generate distinct values for `ADMIN_PASSWORD`, `JWT_SECRET`,
`BROADCAST_PROXY_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, and both Icecast
passwords. Back up `CREDENTIALS_ENCRYPTION_KEY`: stored media credentials are
encrypted with it and cannot be recovered without it.

## Known limitations

- Android standalone mode, Emby, dayparting, RDS, and top-of-hour idents are not
  shipped yet.
- The main web Player is batch-limited and loads admin-only settings;
  StationDetail has more complete personal queue handling.
- Connected-mode Android playback is single-stream; endless local/background
  queues are not wired.
- OpenSubsonic support is intentionally limited to station/internet-radio use
  cases; track streaming and cover art are not implemented.
- The broadcast cache keeps up to 200 tracks per station; monitor disk usage.

Full details: [Project status](docs/status.md), [FAQ](docs/faq.md), and
[todo](docs/todo.md).

## Validation

Release checks passed locally: release metadata, formatting, TypeScript
typecheck, 157 server tests, server and web builds, documentation typecheck,
build and artifact verification. The tag-triggered workflow re-runs these checks
plus Compose validation, image/stack smoke tests, and Android lint before
publishing images or creating this release. Real media-server playback, external
clients, and Cast devices require manual verification.

## License

GPL-3.0. See [LICENSE](LICENSE).
