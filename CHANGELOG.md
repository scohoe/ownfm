# Changelog

All notable changes to OwnFM are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Documentation

- Added a public project-status page with capability, validation, release, and
  backlog snapshots.
- Refreshed deployment, architecture, API, testing, handoff, and landing-page
  documentation to match the implemented server and client behavior.
- Fixed the Docusaurus ESM/CommonJS build failure and added a generated-artifact
  check for missing routes and runtime-error screens.

### Fixed

- Upgrades from older root-run images now repair persistent-volume ownership
  automatically at startup before dropping to the unprivileged runtime user.

### In progress

- M7: Emby connector, dayparting, RDS metadata, top-of-hour idents.
- Android standalone mode parity: direct media-server login, on-device
  scheduler, and TV/Leanback UX.
- Password reset, per-user player settings, and credential-key rotation.

## [0.1.0] - 2026-11-28 — first public preview (release candidate)

### Added

- Multi-backend connectors: Subsonic/OpenSubsonic (Navidrome, etc.), Jellyfin,
  and Plex with plex.tv OAuth.
- User-created stations from genre presets or a weighted AND/OR rules editor.
- Two playback modes: shared Icecast MP3 broadcast and endless personal queues.
- Built-in web player: station tiles, create/edit wizard, now-playing, history,
  pool-health warnings, reorderable sections, six themes.
- Android app (phone + TV) with connected mode, playback, and Google Cast.
- OpenSubsonic subset at `/rest/*` and M3U tuner links for Plex/Jellyfin.
- Web `/resources` page and `/api/metrics` for status and resource monitoring.
- ICY now-playing metadata on broadcast mounts.
- Docker Compose stack: API + web UI, Liquidsoap, and Icecast.

### Changed

- Stabilized broadcast streaming and improved player UX.
- Production image now uses locked dependencies, runs as a non-root user, and
  includes a health check.
- Compose supports versioned release images and pinned, multi-architecture
  Icecast/Liquidsoap sidecars.
- Release packaging includes self-contained sidecar images and a standalone Compose file;
  deployment no longer requires repository engine files or host bind mounts.

### Fixed

- MediaRouteButton translucent-background crash on Android.
- Default station sections now show players at the top.
- Broadcast ICY metadata now stays synchronized and matches the correct mount.
- Interrupted track-cache downloads no longer leave partial files in rotation.

### Security

- Production startup rejects open mode and default or placeholder secrets.
- Settings, user-management, and connection-administration APIs require an
  administrator token; stored media credentials are not returned by the API.
- The Liquidsoap fallback proxy requires a dedicated capability in production.
- Media-server credentials are encrypted at rest with AES-256-GCM and a
  production-required key; existing plaintext rows migrate automatically.
- API and OpenSubsonic authentication failures are throttled per client IP and
  username, returning HTTP 429 with `Retry-After` after the configured limit.

[Unreleased]: https://github.com/scohoe/ownfm/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/scohoe/ownfm/releases/tag/v0.1.0
