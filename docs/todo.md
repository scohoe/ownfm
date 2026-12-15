# OwnFM — To-do and backlog

> **Last reviewed:** 2026-12-15
>
> **Release:** `0.1.1` public preview, published 2026-12-15 (`0.1.0` shipped
> 2026-12-03)

This is the internal task list. The public capability matrix and validation
baseline live in [`status.md`](status.md).

## Release preparation

- [x] Align root/server/web/docs-site versions, Android `versionName`, landing
      page, `.env.example`, Compose image tags, and changelog at the current
      release (`0.1.1`).
- [x] Add the standalone release Compose file and self-contained sidecar images.
- [x] Configure multi-architecture image publishing, SBOMs, provenance, and smoke
      tests in `.github/workflows/release.yml`.
- [x] Apply GPL-3.0 across the repository, README, and landing page.
- [x] Make the GitHub repository public for the public preview.
- [x] Make `ownfm`, `ownfm-icecast`, and `ownfm-liquidsoap` GHCR packages public
      (verified anonymously pullable).
- [x] Run the release workflow's clean-environment image/stack smoke tests and
      confirm green CI for `v0.1.0`.
- [ ] Decide whether to build, sign, and attach an Android APK/AAB.
- [x] Tag `v0.1.0` (2026-12-03), publish the GitHub Release, and verify all
      download/image URLs; `v0.1.1` (2026-12-15) fixes the `0.x` Docker
      `latest` tagging and doc URLs from that release.
- [ ] Set the production `DOCS_URL`, rebuild `site/docs/`, and publish the landing
      page and documentation together.

## Android

- [x] Phone/TV Compose scaffold with Media3 playback.
- [x] Connected mode: server URL/login, station browsing, playback, persisted
      preferences, and Google Cast controls.
- [ ] Standalone mode: direct Subsonic/Jellyfin/Plex login.
- [ ] Standalone mode: on-device station-rule normalization and scheduler.
- [ ] Standalone mode: endless personal playback, background service, and
      notification controls.
- [ ] Wire local ExoPlayer, an endless connected-mode queue, background service,
      and notification controls (the current playback service is empty and the
      manager creates only a Cast player).
- [ ] Fetch more than one personal track in connected mode.
- [ ] Standalone TV/Leanback focus UX and artwork caching.
- [ ] Mirror player options (autoplay, volume, theme) in connected and standalone
      modes.
- [ ] Add device/Android TV/Cast integration coverage.

## Station rules and scheduling

- [x] Weighted include/exclude rules, AND/OR groups, caps, and aliases.
- [x] Preset gallery with search/filter/sort and live pool preview.
- [x] Pool-size guardrails and no-repeat auto-capping.
- [x] Per-listener play history for no-repeat across sessions.
- [ ] Preserve nested API rule groups in the web editor (it currently authors
      flat rules and drops nested groups on edit).
- [ ] Implement or explicitly remove documented `op` rule operators.
- [ ] Use or explicitly deprecate persisted `libraryIds` during connector resolution.
- [ ] Dayparting (M7).
- [ ] Activate crossfade behavior; `crossfadeSec` is currently reserved.
- [ ] Optional top-of-hour idents (M7).
- [ ] AI/TTS persona plugin contract and activation (deferred; off by default).

## Broadcast and stream quality

- [x] Liquidsoap + Icecast stack with per-station MP3 mounts.
- [x] Cache up to 200 pool tracks per station and refresh playlists.
- [x] Same-origin browser stream proxy with MP3 frame alignment.
- [x] ICY now-playing metadata, mount-scoped polling, title normalization, and
      double-decoding.
- [x] Global stream bitrate/sample-rate/channel settings.
- [ ] RDS metadata (M7).
- [ ] Per-station quality override.
- [ ] Adaptive bitrate for personal mode.
- [ ] Apply stream quality to cached transcodes if re-encoding is introduced.
- [ ] Prune obsolete individual files from station broadcast caches.
- [ ] Long-run broadcast/player compatibility test matrix (browser, VLC, Sonos,
      hardware radio, Android/Cast).

## Connectors and integrations

- [x] Subsonic/OpenSubsonic connector.
- [x] Jellyfin connector.
- [x] Plex connector with plex.tv PIN flow.
- [ ] Emby connector (M7).
- [x] OpenSubsonic internet-radio and playlist subset.
- [x] M3U export for Plex/Jellyfin tuner registration.
- [ ] Implement `/rest/stream` and `/rest/getCoverArt` if broader Subsonic client
      compatibility is required.
- [ ] Improve authenticated M3U tuner setup without requiring open mode.

## Player and web UI

- [x] Apply global player settings in the main Player page.
- [x] Six themes (including light/dark/system) with a visual picker.
- [x] Reorderable/persisted station-detail sections.
- [x] Resource/status page and live station now-playing summaries.
- [ ] Let non-admin users open the main Player by separating player-readable
      settings from admin-only `/api/settings`.
- [ ] Continue fetching personal tracks after the main Player's initial 12-track
      batch instead of stopping at the end.
- [ ] Render personal controls for `both` mode in the main Player.
- [ ] Apply remaining player options consistently on StationDetail.
- [ ] Persist player options per user when user accounts are enabled.
- [ ] Add a real play-history API/UI or relabel the current sample/pool list.
- [ ] Add web UI automated tests for critical station/playback/settings flows.

## User accounts and security

- [x] Production refuses open mode and default/placeholder secrets.
- [x] Require administrator roles for settings, users, and connection
      administration.
- [x] Encrypt media credentials at rest with AES-256-GCM and migrate legacy
      plaintext rows automatically; API responses never return stored secrets.
- [x] Rate-limit `/api/auth/login` and OpenSubsonic authentication per client IP
      and username.
- [x] Protect the last remaining administrator from deletion/demotion.
- [ ] Automated credential-encryption key rotation.
- [ ] Password reset/recovery flow for self-hosted installations.
- [ ] Move web JWT storage from localStorage to an httpOnly cookie.
- [ ] Add CSRF protection if cookie-based authentication is introduced.
- [ ] Shared rate-limit storage for multi-replica deployments.
- [ ] Audit log for user/settings changes.

## Documentation and operations

- [x] Docusaurus site with source in `docs/` and output in `site/docs/`.
- [x] Public project-status page and milestone/capability matrix.
- [x] Deployment, API, schema, database, station-rule, FAQ, and M3U guides.
- [x] SQLite backup instructions using `VACUUM INTO`.
- [ ] Publish the documentation at its final production `DOCS_URL`.
- [ ] Add a public troubleshooting matrix for external clients and metadata.
- [ ] Periodically re-run live media-server, Docker smoke, Android device, and
      Cast validation and record the results in `status.md`.
