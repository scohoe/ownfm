# OwnFM — Agent handoff

> **Refreshed:** 2026-12-15
>
> **Version:** `0.1.1` public preview (published 2026-12-15)
>
> **Repository:** `scohoe/ownfm` (public), default branch `main`
>
> **Release state:** `v0.1.0` published 2026-12-03 and `v0.1.1` published
> 2026-12-15, each with GHCR images plus `docker-compose.release.yml` and
> `default.env.example` release assets. See `docs/status.md`.

This is the current implementation handoff. It replaces older notes that
described broadcast metadata as flaky, the repository as proprietary, or Android
standalone as already available.

## 1. Project summary

OwnFM is a self-hosted personal radio application. It connects to
Navidrome/Subsonic, Jellyfin, or Plex and turns a media library into stations with
two playback modes:

- **Broadcast:** one shared Icecast MP3 timeline per station, produced by
  Liquidsoap and playable in browsers, VLC, Sonos, hardware radios, and cars.
- **Personal:** an endless per-listener queue with no-repeat windows, artist
  separation, weighted selection, and persisted play history.

Surfaces include the Fastify API, SQLite storage, a React/Vite web player, an
Android phone/TV app in connected mode, an OpenSubsonic subset, and M3U export.
The project is licensed under GPL-3.0.

## 2. Current milestone state

| Milestone              | Status      | Notes                                                                                                                   |
| ---------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| M0 Repo bootstrap      | Complete    | Workspaces, Compose, CI, release tooling, GPL-3.0.                                                                      |
| M1 Backend + Subsonic  | Complete    | Connectors, station CRUD, scheduler, pool guardrails.                                                                   |
| M2 Broadcast engine    | Complete    | Liquidsoap + Icecast, caching, playlists, refresh, ICY metadata.                                                        |
| M3 Web player          | Complete    | Station management, playback, settings, users, resources.                                                               |
| M4 Jellyfin + Plex     | Complete    | Both connectors; Plex PIN/token flow.                                                                                   |
| M5 OpenSubsonic + M3U  | Complete    | Documented subset and tuner export.                                                                                     |
| M6 Android scaffold    | Complete    | Kotlin/Compose, phone/TV, Media3, minSdk 26.                                                                            |
| M6b Android connected  | Basic       | Server login/browsing, single-stream/Cast playback, persisted preferences; endless local/background queue is not wired. |
| M6b Android standalone | In progress | Direct media-server login and on-device scheduler are not shipped.                                                      |
| M7 extended features   | In progress | ICY now-playing shipped; Emby/dayparting/RDS/idents remain.                                                             |

See [`status.md`](status.md) for the full capability and validation matrix.

## 3. Implemented architecture

### Server (`server/`)

- Fastify serves the REST API, OpenSubsonic subset, static web build, health,
  metrics, stream proxy, and same-origin live broadcast proxy.
- `node:sqlite` stores connections, stations, play history, users, and settings.
- Connectors normalize Subsonic, Jellyfin, and Plex into the shared `Track`
  contract. `emby` is reserved but not implemented.
- `Scheduler` resolves pools, caches them for five minutes, applies weighted
  no-repeat/artist-separation selection, and persists per-listener history.
- `BroadcastService` caches up to 200 tracks per station, writes playlists and
  `radio.liq`, regenerates mounts, refreshes pools, and polls current metadata.
- Local accounts use scrypt hashes and admin/user roles. Media credentials are
  encrypted with AES-256-GCM in production and migrated from legacy plaintext.
- API and OpenSubsonic login throttling is process-local.

### Engine (`engine/`)

- OwnFM sidecar images use digest-pinned LibreTime Icecast 2.4.4 and Liquidsoap
  2.4.6.
- Icecast exposes `http://<host>:8000/<slug>.mp3` mounts.
- Liquidsoap reads station playlists and feeds the matching Icecast mount.
- The supervisor watches `radio.liq` and restarts Liquidsoap when it changes.
- `rebuild-liq.sh` regenerates the multi-station Liquidsoap configuration.

### Web (`web/`)

React 18, React Router, and Vite. Pages include Login, Stations, StationNew,
StationDetail, Player, Connections, Resources, and Settings (including user
management). The server serves the production bundle from `web/dist` (or
`WEB_DIST_DIR`).

### Android (`android/`)

Kotlin, Jetpack Compose, Compose TV, Media3/ExoPlayer, Retrofit/OkHttp, DataStore,
and Google Cast. Connected mode is a basic scaffold: server login, station
browsing, one-track personal playback, broadcast URL playback, and Cast controls.
The playback manager creates only a Cast player, the playback service is empty,
and no endless local/background queue is wired. Standalone connectors and the
in-memory scheduler are also unwired stubs.

### Documentation (`docs/`, `docs-site/`, `site/`)

- Markdown source lives in `docs/`.
- Docusaurus configuration and theme live in `docs-site/`.
- `npm run docs:build` writes generated files to `site/docs/` (Git-ignored).
- `site/` is the upload-ready landing page plus generated docs; it has no
  landing-page build step or CDN dependency.

## 4. Key files

| Path                                         | Responsibility                                                     |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `server/src/app.ts`                          | Route wiring, auth hooks, live stream proxy, tune-in URL behavior. |
| `server/src/config.ts`                       | Environment parsing and production security validation.            |
| `server/src/auth.ts`                         | JWT and open-mode behavior.                                        |
| `server/src/connections/service.ts`          | Connection CRUD and credential handling.                           |
| `server/src/connections/credentialCrypto.ts` | AES-256-GCM credential encryption and migration.                   |
| `server/src/services/loginRateLimit.ts`      | API/OpenSubsonic failed-login throttling.                          |
| `server/src/services/settings.ts`            | Stream and player settings.                                        |
| `server/src/services/users.ts`               | Local account management.                                          |
| `server/src/stations/schema.ts`              | Zod contracts and rule normalization.                              |
| `server/src/stations/scheduler.ts`           | Pool resolution and personal selection.                            |
| `server/src/stations/service.ts`             | Station CRUD and cache invalidation.                               |
| `server/src/stations/presets.ts`             | Built-in station presets.                                          |
| `server/src/broadcast/service.ts`            | Cache, playlists, Liquidsoap config, ICY polling.                  |
| `server/src/rest/routes.ts`                  | OpenSubsonic-compatible subset.                                    |
| `engine/supervise.sh`                        | Liquidsoap watchdog.                                               |
| `web/src/pages/Player.tsx`                   | Main web playback experience.                                      |
| `web/src/pages/StationDetail.tsx`            | Station-specific playback and management.                          |
| `web/src/pages/Settings.tsx`                 | Stream/player settings and user administration.                    |
| `docs-site/docusaurus.config.ts`             | Public docs inclusion, metadata, navbar, footer.                   |
| `docs-site/sidebars.ts`                      | Public documentation navigation.                                   |

## 5. Validation baseline (2026-12-15)

Passed against the reviewed working tree:

- `npm run typecheck`
- `npm test` — 12 files, 157 tests
- `npm run build`
- `npm run docs:typecheck`
- `npm run docs:build` (includes the generated-artifact check)
- `npm run format:check`
- `npm run release:check`
- `docker compose config -q`
- `docker compose -f docker-compose.release.yml config -q`
- `android/gradlew.bat lint`

Not claimed by this local baseline: live media-server playback or physical
Android/Cast testing. Production image builds and full-stack smoke tests run in
CI and in the tag-triggered release workflow (both green for `v0.1.0` and
`v0.1.1`). Run the smoke scripts locally before tagging when Docker is
available:

```bash
docker compose build
bash scripts/smoke-container.sh ownfm-server:dev
bash scripts/smoke-stack.sh docker-compose.yml local
```

## 6. Release state

- Versions agree at `0.1.1` across npm packages, Android, the landing page,
  `.env.example`, and the changelog.
- `.github/workflows/release.yml` publishes three multi-arch GHCR images and
  creates a GitHub Release with the standalone Compose file and example
  environment (asset name `default.env.example`).
- `docker-compose.release.yml` has no build contexts or engine bind mounts.
- The GitHub repository and all three GHCR packages are public;
  `gh release view v0.1.1` reports the published Release with both assets.
- `v0.1.1` fixed the `0.1.0` packaging defect where a Docker `latest` tag was
  published for the `0.x` line (`flavor: latest=false` now reserves it for
  stable `1.x`+). Open: decide whether to attach a signed Android APK to a
  future release.

## 7. Remaining work

### Highest priority

1. Fix client parity: non-admin main Player access, endless web personal batch
   loading, `both`-mode controls, and Android local/background queue playback.
2. Implement Android standalone direct-login and on-device scheduling.
3. Finish M7: Emby connector, dayparting, RDS metadata, optional idents.
4. Cut the next patch release from accumulated fixes; do not retag published
   versions.

### Security and account polish

- Automated credential-encryption key rotation.
- Password reset/recovery flow.
- Move web JWT storage from localStorage to an httpOnly cookie; add CSRF
  protection if that happens.
- Audit logging for user/settings changes.
- Shared rate-limit storage for multi-replica deployments.

### Player and stream polish

- Per-user player settings and consistent StationDetail behavior.
- Android player-setting parity.
- Per-station stream-quality overrides.
- Adaptive bitrate for personal playback.
- Cached-transcode quality behavior if re-encoding is introduced.

## 8. Run and debug

From the repository root:

```bash
npm install
npm run dev:server
npm run dev:web
```

Full Docker stack:

```bash
cp .env.example .env
# Replace every required secret before starting.
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
docker compose logs -f icecast
```

Useful checks:

```bash
curl http://localhost:4550/healthz
curl http://localhost:4550/api/metrics
curl -s http://localhost:8000/ | head
```

Documentation:

```bash
npm run docs:install
npm run docs:dev
npm run docs:build
npm run docs:check
npm run docs:serve
```

Android:

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

On Windows PowerShell, invoke `.\gradlew.bat` instead of `./gradlew`.

## 9. Known gotchas

1. `localhost` inside a container refers to that container. Use a LAN IP or
   `host.docker.internal` for host services.
2. Production refuses open mode and placeholder secrets. Keep the separate JWT,
   broadcast-proxy, and credential-encryption keys safe.
3. Losing `CREDENTIALS_ENCRYPTION_KEY` makes encrypted connection credentials
   unrecoverable; back it up separately from SQLite.
4. The server must reach the media server. Liquidsoap normally reads cached
   local files; remote fallback URLs use the OwnFM proxy, so Liquidsoap must also
   reach `SERVER_INTERNAL_URL`. Direct media-server access from Liquidsoap is
   needed only in no-cache mode.
5. `tuneInBaseUrl` must point to Icecast (usually port 8000), not the web app
   origin (port 4550).
6. ICY metadata is delivered only when the client sends `Icy-MetaData: 1`.
   Browsers use `/api/stations/:id/nowplaying` instead.
7. Liquidsoap can log duration/size warnings for media files with attached cover
   art. If label drift returns, compare the mount title, `/nowplaying`, and
   Liquidsoap logs across multiple transitions.
8. Port 8000 may conflict with local media tools. Check listeners before
   starting the stack.
9. Fastify can reject empty bodies sent with `Content-Type: application/json`;
   omit the header when there is no body.
10. M3U tuner endpoints require Bearer auth outside open mode. Plex/Jellyfin may
    need a reverse proxy or the raw public Icecast URL.
11. The web rule editor uses flat rules and top-level AND/OR; the API supports
    nested groups, but editing does not preserve them. `op` is documented but
    not applied by connectors, and `libraryIds` is stored but unused.
12. Scheduler history exists in SQLite, but there is no play-history API/UI.
    Station cards use gradient avatars; player/now-playing views use track art.
13. Broadcast cache files are bounded per station but obsolete individual files
    are not pruned until the station cache is removed.
14. Hard-refresh the web UI after rebuilding if an old bundle is cached.

## 10. Suggested next-agent prompt

```text
Continue OwnFM from C:\dev\ownfm. Read docs/status.md and this handoff first.

The 0.1.1 public preview is published (repo and GHCR packages public). Do not
assume older notes about flaky ICY metadata or shipped Android standalone mode
are current.

1. Choose a bounded task from docs/status.md or docs/todo.md.
2. Inspect the relevant implementation and tests before editing.
3. Add regression coverage for behavior changes.
4. Run npm run typecheck, npm test, npm run build, and the relevant docs checks.
5. If touching station rules or Track, update docs/schema.md and both platform
   implementations in the same change.
6. Update docs/status.md and this handoff when milestone or release state changes.
```
