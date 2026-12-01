---
title: "Architecture"
description: "Runtime architecture, data flow, and component responsibilities."
sidebar_label: "Architecture"
sidebar_position: 1
---

# OwnFM — Architecture

This document describes the runtime architecture, data flow, and component
responsibilities.

## Contents

- [Overview](#overview)
- [Component responsibilities](#component-responsibilities)
- [Data flow](#data-flow)
- [Storage](#storage)
- [Networking](#networking)
- [Security](#security)
- [Extensibility](#extensibility)

## Overview

OwnFM is a self-hosted application with three runtime surfaces:

1. **Server** (TypeScript/Node, Fastify, SQLite) — connectors, scheduler, API,
   auth, broadcast orchestration.
2. **Engine** (Docker only) — Liquidsoap + Icecast sidecars producing broadcast
   MP3 streams.
3. **Clients** — web player (React/Vite SPA served by the server), Android app
   (phone + TV), and any external OpenSubsonic/M3U client.

## Component responsibilities

### Server (`server/`)

- **Connectors** (`src/connectors/*`): normalize media-server APIs (Subsonic,
  Jellyfin, Plex) into the shared `Track` model. Each implements the
  `Connector` interface (`test`, `getLibraryMeta`, `resolvePool`, `streamUrl`).
  Emby is a reserved connection type but is not implemented yet.
- **ConnectionService** (`src/connections/service.ts`): CRUD over stored
  connections. Credential encryption and legacy migration are handled by
  `connections/credentialCrypto.ts`; API responses redact stored credentials.
- **StationService** (`src/stations/service.ts`): CRUD over stations (rules JSON).
- **Scheduler** (`src/stations/scheduler.ts`): resolves station rules into a track
  pool (cached 5 min), produces endless personal queues with no-repeat windows
  and artist separation, persists play history per (station, listener).
- **BroadcastService** (`src/broadcast/service.ts`): for broadcast stations,
  resolves the pool, caches tracks to disk, writes `.m3u` playlists +
  `stations.json` + `radio.liq`, triggering Liquidsoap reload.
- **Auth** (`src/auth.ts`): open mode (empty `ADMIN_PASSWORD`, development only)
  or JWT-based local accounts. `services/users.ts` manages scrypt-hashed accounts
  and roles; `services/loginRateLimit.ts` throttles API and OpenSubsonic logins.
- **Settings** (`src/services/settings.ts`): global stream-quality and player
  options stored in SQLite.
- **REST/OpenSubsonic** (`src/rest/routes.ts`): minimal Subsonic subset so
  stations appear in third-party clients.
- **Proxy endpoints** (`src/app.ts`): `/api/proxy/stream` (media-server streams)
  and `/api/stations/:id/stream/live` (Icecast mount, MP3-frame-aligned).

### Engine (`engine/`)

- **Icecast** (OwnFM sidecar image over digest-pinned LibreTime Icecast 2.4.4):
  serves `http://host:8000/<slug>.mp3` per mount, with its config template and
  credential-rendering entrypoint baked in.
- **Liquidsoap** (OwnFM sidecar image over digest-pinned Liquidsoap 2.4.6): reads
  station `.m3u` playlists and broadcasts each to its Icecast mount. Its supervisor
  is baked in, watches `radio.liq` mtime, and restarts Liquidsoap automatically.
- **rebuild-liq.sh**: regenerates `radio.liq` for multi-station from `stations.json`.

### Web player (`web/`)

- React 18 + Vite + React Router. Served as static files by the server in
  production (`WEB_DIST_DIR` / `../web/dist`).
- Pages: Login, Stations, StationNew, StationDetail, Player, Connections,
  Resources, and Settings (including user management).
- The main Player currently requires admin-only settings and fetches a fixed
  12-track personal batch; StationDetail has more complete queue loading.

### Android (`android/`)

- Kotlin, Jetpack Compose (+ Compose TV), Media3/ExoPlayer, minSdk 26.
- Connected mode: basic server login, station browsing, single-stream playback,
  and Google Cast scaffolding. An endless local/background queue is not wired.
- Standalone mode (in progress): direct media-server login + on-device scheduler;
  current connectors/scheduler/playback service are stubs.

## Data flow

### Personal mode (endless queue)

1. Client calls `GET /api/stations/:id/personal?n=N`.
2. Scheduler loads/caches the station's pool (resolve rules across connections).
3. For each requested track: filter by no-repeat window + artist separation,
   weighted random pick, relax rules if needed, persist to `play_history`.
4. Returns tracks with `playUrl` (direct media-server stream or proxied).
   The server can continue producing tracks, but the main web Player currently
   fetches one 12-track batch and Android connected mode requests one track;
   StationDetail has more complete batch loading.

### Broadcast mode (shared stream)

1. On station create/update, `BroadcastService.regenerate()` resolves the pool,
   caches up to 200 tracks to `/playlists/cache/<slug>/`, writes `<slug>.m3u`,
   updates `stations.json`, and regenerates `/playlists/radio.liq`.
2. Supervisor restarts Liquidsoap on `radio.liq` change.
3. Liquidsoap reads the playlist (reload on change) and broadcasts to Icecast.
4. Clients tune in to `http://host:8000/<slug>.mp3` (shared timeline).
5. A periodic refresher (every `PLAYLIST_REFRESH_MINUTES`) re-resolves pools.

### Connection test / library meta

1. `POST /api/connections/:id/test` runs `connector.test()`.
2. `GET /api/connections/:id/meta` runs `getLibraryMeta()` and touches `lastSync`.

## Storage

- SQLite (`DATABASE_PATH`): `connections`, `stations`, `play_history`, `users`,
  and `settings`.
- Shared Docker volume `ownfm_playlists` (`PLAYLIST_DIR`): station `.m3u` files,
  `stations.json`, `radio.liq`, and cached MP3s under `cache/`.
- Web build output served statically.

## Networking

- Server listens on `SERVER_PORT` (default 4550).
- Icecast on `ICECAST_PORT` (default 8000).
- Inside Docker, containers use service names (`server`, `icecast`); the host is
  reached via `host.docker.internal` or LAN IP.
- The server must reach the media server to resolve metadata and download cache
  files. Liquidsoap normally reads those local files from the shared volume;
  remote fallback URLs go through the OwnFM proxy, so Liquidsoap must reach
  `SERVER_INTERNAL_URL`. Direct media-server reachability from Liquidsoap is
  required only in no-cache mode.

## Security

- Open mode is available only outside production when `ADMIN_PASSWORD` is empty.
  Production startup rejects open mode and default/placeholder secrets.
- Otherwise JWT (HS256 via `jose`) with `JWT_SECRET`, TTL `JWT_TTL_SEC`.
- Local passwords use salted scrypt hashes. Settings, users, and connection
  administration require an administrator token; the last admin is protected.
- Media-server credentials are encrypted at rest with AES-256-GCM in production.
  Legacy plaintext rows migrate on startup, and API responses redact credentials.
- `/rest/*` auth uses `?u=&p=` (plain or hex-encoded) in non-open mode. Failed
  API and OpenSubsonic logins are throttled per client IP and username.
- The broadcast proxy validates target origin against known connections and uses
  a separate `BROADCAST_PROXY_SECRET` capability in production.
- The same-origin live broadcast proxy is public by design; direct Icecast access
  remains governed by the operator's network and reverse-proxy configuration.
- Plex OAuth uses the plex.tv PIN flow.

## Extensibility

- Connectors are pluggable: implement `Connector`, register in
  `connectors/index.ts`. Emby is planned for M7.
- Station rules are a shared [data contract](./schema.md) across server + Android.
- AI/TTS persona layer: reserved plugin contract, off by default.
- Idents: `introIdents` reserved hook (Liquidsoap `single()`), off by default.
- Dayparting: `dayparting` reserved field (M7).
