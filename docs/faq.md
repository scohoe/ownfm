# OwnFM — FAQ

## General

**What is OwnFM?**
A self-hosted app that connects to your music server (Navidrome/Subsonic, Jellyfin,
Plex) and turns your library into 24/7 radio stations — both shared broadcast
streams and personal endless queues.

**Is it free / open source?**
Private project; license TBD (GPL-3.0 suggested if published later).

**Does it copy my music?**
No. The scheduler reads live through connectors. Broadcast mode caches a small
number of tracks to disk for Liquidsoap, but the library stays on your server.

## Setup

**`/healthz` returns ok but the UI can't reach my media server.**
The base URL must be reachable from inside the container. Use a LAN IP or
`host.docker.internal`, not `localhost`.

**Broadcast is silent.**
Liquidsoap couldn't fetch media-server URLs. Check that the server is reachable
from the `liquidsoap` container and that Subsonic stream URLs carry auth in the
query string (they do by default). See [testing-working-model.md](testing-working-model.md).

**401 on `/rest`.**
Set `ADMIN_PASSWORD` in `.env` and pass the same credentials in the Subsonic
client, or leave it empty for open dev mode.

**Container won't start.**
Check `docker compose logs server`.

## Stations

**"Pool is empty."**
Widen include rules or check the connection's Load library output.

**No-repeat window auto-capped.**
Pool too small for the window. See [station-rules.md](station-rules.md) §Pool-size guardrail.

**Can I mix broadcast and personal?**
Yes — mode `both`. Broadcast is a shared timeline; personal is per-listener.

## Clients

**Which Subsonic apps work?**
Feishin, Ultrasonic, Amperfy, etc. Point them at `http://<host>:4550`.

**Can I use Sonos / hardware radios?**
Yes — they tune in to the Icecast MP3 URL directly.

## Android

**Standalone mode status?**
In progress. Connected mode (server-backed) is available now.
