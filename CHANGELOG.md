# Changelog

All notable changes to OwnFM are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### In progress
- M7: Emby connector, dayparting, RDS metadata, top-of-hour idents.
- Android standalone mode parity: direct media-server login, on-device
  scheduler, and TV/Leanback UX.
- User accounts, per-user player settings, auth hardening.

## [0.1.0] — first public preview

> Rename this section to `## [0.1.0] - YYYY-MM-DD` on release day and add a
> short "Added / Changed / Fixed" split using the entries below.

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

### Fixed
- MediaRouteButton translucent-background crash on Android.
- Default station sections now show players at the top.
