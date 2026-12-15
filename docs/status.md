---
title: "Project status"
description: "Current OwnFM capabilities, validation results, release readiness, and remaining work."
sidebar_label: "Project status"
sidebar_position: 2
---

# OwnFM — Project status

> **Reviewed:** 2026-12-15
>
> **Version:** `0.1.1`
>
> **Stage:** public preview, published

This page is a snapshot of the implementation and the checks run during the
2026-12-15 review. It distinguishes working features from reserved or unfinished
ones so the landing page, README, and public documentation tell the same story.

## At a glance

OwnFM currently provides a self-hosted server, a Docker broadcast engine, a React
web player, and a basic Android connected-mode client. It supports Subsonic/OpenSubsonic
(Navidrome and compatible servers), Jellyfin, and Plex connections; weighted
station rules; endless personal queues; shared Icecast MP3 broadcasts; and
OpenSubsonic/M3U integration for existing clients.

The main unfinished areas are Android standalone mode and the remaining M7 work:
Emby, dayparting, RDS metadata, and top-of-hour idents. The repository and the
three GHCR packages are public. `v0.1.0` was published on 2026-12-03 with the
standalone Compose file and example environment attached as release assets;
`v0.1.1` (2026-12-15) is a packaging/documentation patch that fixes the Docker
`latest` tagging for `0.x` releases and corrects the download URLs.

## Milestone status

| Milestone                        | Status      | Current state                                                                                                                            |
| -------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| M0 — Repository bootstrap        | Complete    | npm workspaces, Docker Compose, CI, release tooling, GPL-3.0 license.                                                                    |
| M1 — Backend core + Subsonic     | Complete    | Fastify, SQLite, normalized connectors, station CRUD, scheduler, pool guardrails.                                                        |
| M2 — Broadcast engine            | Complete    | Liquidsoap + Icecast sidecars, per-station mounts, playlists, caching, refresh.                                                          |
| M3 — Web player                  | Complete    | Station management, personal/broadcast playback, settings, users, resources.                                                             |
| M4 — Jellyfin + Plex             | Complete    | Both connectors are implemented; Plex supports the plex.tv PIN flow.                                                                     |
| M5 — OpenSubsonic + M3U          | Complete    | A documented OpenSubsonic subset and per-station M3U export are available.                                                               |
| M6 — Android scaffold            | Complete    | Kotlin/Compose app for phone and TV, minSdk 26, Media3 playback.                                                                         |
| M6b — Android connected mode     | Basic       | Server login, station browsing, single-stream/Cast playback, and persisted preferences; queue/background/local ExoPlayer parity remains. |
| M6b — Android standalone mode    | In progress | Direct media-server login and on-device scheduling are not shipped.                                                                      |
| M7 — Extended broadcast features | In progress | ICY now-playing is implemented; Emby, dayparting, RDS, and idents remain.                                                                |

## Capability inventory

| Area                            | Status                            | Notes                                                                                                                                                              |
| ------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Subsonic/OpenSubsonic connector | Available                         | Library metadata, pool resolution, favorites/recency rules, authenticated streaming.                                                                               |
| Jellyfin connector              | Available                         | User authentication, library metadata, normalized tracks and playback URLs.                                                                                        |
| Plex connector                  | Available                         | PIN/token authentication, music sections, and direct stream URLs.                                                                                                  |
| Emby connector                  | Reserved                          | The connection type exists in the contract, but no implementation is registered.                                                                                   |
| Station authoring               | Available                         | Presets, weighted flat rules with top-level AND/OR, exclusions, caps, and preview. The API also supports nested groups; the web editor does not yet preserve them. |
| Personal playback               | Server available; clients partial | Per-listener queues, no-repeat windows, artist separation, and persisted scheduler history. The main web Player is batch-limited; StationDetail loads more.        |
| Broadcast playback              | Available                         | Shared Icecast MP3 timelines with a bounded persistent cache of up to 200 pool tracks per station.                                                                 |
| Broadcast metadata              | Available                         | `/nowplaying`, mount-scoped Icecast metadata polling, and ICY forwarding for compatible clients.                                                                   |
| Stream quality                  | Available                         | Global bitrate/sample-rate/channel settings; per-station override is still open.                                                                                   |
| Web UI                          | Available                         | Login, connections, stations, player, settings/user management, track artwork, gradient station avatars, and resource monitoring.                                  |
| Android connected mode          | Basic                             | Phone/TV scaffold backed by the OwnFM server with station browsing, single-stream playback, and Google Cast controls; no endless local queue yet.                  |
| Android standalone mode         | In progress                       | No direct-to-media-server login or on-device scheduler is documented as shipped.                                                                                   |
| OpenSubsonic API                | Partial by design                 | Internet radio and playlist endpoints work; `/rest/stream` and `/rest/getCoverArt` are not implemented.                                                            |
| M3U export                      | Available                         | Useful for Plex/Jellyfin tuners; authenticated deployments may need a proxy or raw mount URL.                                                                      |
| Local accounts                  | Available                         | Scrypt password hashes, admin/user roles, last-admin protection.                                                                                                   |
| Credential protection           | Available                         | AES-256-GCM encryption at rest in production, with legacy plaintext migration.                                                                                     |
| Login throttling                | Available                         | Process-local API and OpenSubsonic throttling with `429` and `Retry-After`.                                                                                        |
| Resource monitoring             | Available                         | `/api/metrics` plus aliases and a web page that polls every 10 seconds.                                                                                            |
| Documentation website           | Available                         | Docusaurus source in `docs/`, verified build output in `site/docs/`, landing page in `site/`; the build rejects missing routes and runtime-error pages.            |

## Validation snapshot

The following checks were run against the working tree on 2026-12-15:

| Check                                                    | Result        | Scope                                                                                     |
| -------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `npm run typecheck`                                      | Passed        | Server and web TypeScript projects.                                                       |
| `npm test`                                               | Passed        | 12 server test files, 157 tests.                                                          |
| `npm run build`                                          | Passed        | Server compilation and Vite production web build.                                         |
| `npm run docs:typecheck`                                 | Passed        | Docusaurus configuration, theme, and TypeScript.                                          |
| `npm run docs:build`                                     | Passed        | Static documentation generated into `site/docs/` with the standard webpack/SSG pipeline.  |
| `npm run docs:check`                                     | Passed        | 12 expected pages exist and no generated HTML contains a Docusaurus runtime-error screen. |
| `npm run release:check`                                  | Passed        | Version, changelog, Android, landing-page, and Compose metadata agree at `0.1.1`.         |
| `npm run format:check`                                   | Passed        | Root formatting check.                                                                    |
| `docker compose config -q`                               | Passed        | Source-build Compose stack.                                                               |
| `docker compose -f docker-compose.release.yml config -q` | Passed        | Standalone published-image Compose file.                                                  |
| `android/gradlew.bat lint`                               | Passed        | Android lint, including debug compilation.                                                |
| `gh release view v0.1.0` / remote tags                   | Published     | `v0.1.0` published 2026-12-03 with both release assets; GHCR `0.1.0` images anonymously pullable. |

These results do not replace a clean-clone Docker smoke test or live playback
verification against a real media server. Container image builds, stack smoke
tests, and device-specific playback remain release checks rather than results
claimed by this review.

## Release readiness

The repository is internally consistent at `0.1.1`:

- root, server, web, and docs-site package versions match;
- the GitHub repository and all three GHCR packages (`ownfm`, `ownfm-icecast`,
  `ownfm-liquidsoap`) are public and anonymously pullable;
- GPL-3.0 is applied;
- Android `versionName`, the landing-page version, `.env.example`, and the
  changelog agree;
- `docker-compose.release.yml` references the three versioned GHCR images and
  does not require repository engine bind mounts;
- the release workflow publishes AMD64/ARM64 images with SBOMs and provenance,
  smoke-tests the standalone stack, and creates the GitHub Release with the
  standalone Compose file and example environment attached.

`v0.1.0` was published on 2026-12-03 (release workflow run green; assets
downloadable). `v0.1.1` fixes the one packaging defect from that release — a
Docker `latest` tag was published for the `0.x` line — and syncs the in-repo
documentation with the published state. The landing-page `/releases/latest`
links resolve to the newest non-prerelease GitHub Release and the
published-image commands in the README and deployment guide are usable as
written. Fix forward with patch releases; do not retag or overwrite a published
image version.

## Known limitations and reserved features

- **Android standalone:** direct media-server login, on-device scheduling, and
  standalone TV UX are still in progress. Broadcast always requires the server
  and engine stack.
- **Emby:** reserved in schemas and API validation only; not an available
  connector.
- **Dayparting, crossfade, idents, AI/TTS:** schema hooks or design space only.
  They are not active user-facing features.
- **RDS:** not implemented. ICY now-playing metadata is available for compatible
  internet-radio clients and the web UI.
- **OpenSubsonic:** intentionally limited to station/internet-radio use cases;
  track streaming and cover art endpoints are documented as unimplemented.
- **Broadcast cache:** up to 200 tracks are persisted per station rather than
  duplicating the full library. Operators should monitor disk usage. The server
  must reach the media server; Liquidsoap reads local cache files and must reach
  the server proxy when a remote fallback URL is used.
- **Authenticated M3U tuners:** Plex/Jellyfin cannot add the OwnFM Bearer header
  themselves. Use a trusted reverse proxy or register the raw Icecast URL.
- **Rate limiting:** process-local. Multi-replica deployments need a shared
  store for a global limit.
- **Account security polish:** password reset, credential-key rotation, audit
  logging, cookie-based JWT storage, and CSRF protection are not complete.
- **Player settings:** primarily global; per-user settings and complete
  StationDetail/Android parity remain open.
- **Main web Player:** fetches 12 personal tracks and does not request another
  batch. It also loads admin-only settings, so non-admin users cannot currently
  open it, and `both` mode renders broadcast controls rather than personal
  controls. StationDetail has more complete personal queue handling.
- **Android playback:** connected mode fetches one personal track and constructs
  only a Cast player. Local ExoPlayer, background queues, notifications, and
  endless connected playback are not wired.
- **History and artwork:** scheduler history is persisted, but there is no
  play-history API/UI. Station cards use deterministic gradients; track artwork
  is used in now-playing/player views.
- **Rule/UI parity:** the API supports nested groups, but the web editor handles
  flat rules and does not preserve nested groups on edit. Documented `op`
  operators are not applied by connectors, and `libraryIds` is stored but not
  used during resolution.
- **Cache lifecycle:** obsolete individual files are not pruned from a station
  cache; the whole cache is removed on station rename/delete.
- **Automated client coverage:** there are no web UI or Android unit/instrumentation
  tests in the current tree.
- **Stream quality:** global settings are implemented; per-station quality and
  adaptive personal bitrate are not.
- **Documentation publishing:** no automated site-deployment workflow is
  configured. Hosting is manual, and the production `DOCS_URL` is not known yet;
  local builds intentionally use `https://your-domain.example` canonical URLs.
- **Live verification:** automated tests use fixtures and in-memory storage.
  Real media-server reachability, external clients, Cast devices, and long-run
  broadcast behavior need manual or container smoke-test coverage.

## Next work

1. Fix client-parity gaps: non-admin main Player access, endless personal batch
   loading, `both`-mode controls, and Android local/background queue playback.
2. Finish Android standalone mode and TV/Leanback parity; decide whether to
   build, sign, and attach an Android APK release artifact.
3. Implement the remaining M7 features: Emby, dayparting, RDS, and optional
   idents.
4. Complete rule/UI parity, cache lifecycle, security, and player-setting work in
   `docs/todo.md`.
5. Expand automated and live integration coverage for the web UI, Android,
   media servers, external radio clients, and Cast, and set the production
   `DOCS_URL` for the documentation build.

## Keeping this page current

Update this snapshot whenever a milestone changes, a release is published, or a
new validation baseline is established. Link to the detailed references instead
of duplicating them:

- [Deployment](./deployment.md) — installation, upgrades, reverse proxies, backups
- [Architecture](./architecture.md) — components and runtime data flow
- [HTTP API](./api.md) — endpoints, authentication, settings, and errors
- [Station rules](./station-rules.md) — rule semantics and pool guardrails
- [Shared data model](./schema.md) and [database schema](./database.md)
- [Development](./development.md) — local setup and contributor workflow
- [FAQ](./faq.md) and [M3U tuner setup](./m3u-tuner.md)
