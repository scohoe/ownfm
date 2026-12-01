---
title: "FAQ"
description: "Answers to common OwnFM setup, station, and client questions."
sidebar_label: "FAQ"
sidebar_position: 3
---

# OwnFM — FAQ

## General

**What is OwnFM?**
A self-hosted app that connects to your music server (Navidrome/Subsonic, Jellyfin,
Plex) and turns your library into 24/7 radio stations — both shared broadcast
streams and personal endless queues.

**Is it free / open source?**
Yes. OwnFM is free software licensed under the [GNU General Public License
v3.0](https://github.com/scohoe/ownfm/blob/main/LICENSE).

**Does it copy my music?**
It does not duplicate your full library. The scheduler reads live through
connectors. Broadcast mode keeps a bounded persistent cache of up to 200 tracks
per station for Liquidsoap; your media library stays on your media server.

## Setup

**`/healthz` returns ok but the UI can't reach my media server.**
The base URL must be reachable from inside the container. Use a LAN IP or
`host.docker.internal`, not `localhost`.

**Broadcast is silent.**
Check that the server can reach the media server and that Liquidsoap can read
the shared cache. Remote fallback URLs use the OwnFM proxy, so Liquidsoap must
also reach `SERVER_INTERNAL_URL`. Direct media-server access from Liquidsoap is
needed only in no-cache mode. See the production checklist in
[Deployment](./deployment.md#production-checklist).

**401 on `/rest`.**
Pass the configured `ADMIN_USER` and `ADMIN_PASSWORD` in the Subsonic client.
Production does not allow open mode.

**Container won't start.**
Check `docker compose logs server`. Production requires non-placeholder admin,
JWT, broadcast-proxy, and Icecast credentials plus a valid base64
`CREDENTIALS_ENCRYPTION_KEY`; copy all required values from `.env.example` and
replace them before starting.

**429 or `Retry-After` on login.**
Too many failed API/OpenSubsonic login attempts occurred for your client address
and username. Wait for the indicated window (default 15 minutes) or adjust
`LOGIN_RATE_LIMIT_MAX_ATTEMPTS` / `LOGIN_RATE_LIMIT_WINDOW_SEC`.

## Stations

**"Pool is empty."**
Widen include rules or check the connection's Load library output.

**No-repeat window auto-capped.**
Pool too small for the window. See
[Station rules](./station-rules.md#pool-size-guardrail).

**Can I mix broadcast and personal?**
Yes — mode `both`. Broadcast is a shared timeline; personal is per-listener.

## Clients

**Which Subsonic apps work?**
Feishin, Ultrasonic, Amperfy, etc. Point them at `http://<host>:4550`.

**Can I use Sonos / hardware radios?**
Yes — they tune in to the Icecast MP3 URL directly.

## Android

**Standalone mode status?**
In progress. Connected mode is a basic server-backed scaffold with station
browsing, single-stream playback, and Cast controls; endless local/background
queues are not wired yet.
