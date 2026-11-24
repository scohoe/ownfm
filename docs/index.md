---
title: "OwnFM"
description: "24/7 personal radio stations built from your own media server."
---

**24/7 personal radio stations built from your own media server.**

OwnFM connects to your Navidrome/Subsonic, Jellyfin, or Plex server and turns
your music library into real radio stations you create — genre groupings,
artists, decades, custom mixes with weights — then runs them 24/7 in two modes:

- **Broadcast** — each station becomes a shared Icecast MP3 stream. Everyone
  tuned in hears the same thing, in any web player, VLC, Sonos, or car.
- **Personal** — an endless, non-repeating timeline per listener in the built-in
  web player and Android app (phone + Android TV).

<Warning>
  OwnFM is **in development** (M0–M6 landed; M7 + Android feature work in progress).
</Warning>

## Explore the docs

<CardGroup cols={2}>
  <Card title="Deployment" icon="container" href="/deployment">
    Run OwnFM with Docker Compose and configure it for production.
  </Card>
  <Card title="Architecture" icon="diagram-project" href="/architecture">
    How the connectors, scheduler, and broadcast engine fit together.
  </Card>
  <Card title="HTTP API" icon="plug" href="/api">
    Every REST endpoint, authentication, and the OpenSubsonic subset.
  </Card>
  <Card title="Station rules" icon="sliders" href="/station-rules">
    Build stations with include/exclude rules, weights, and caps.
  </Card>
  <Card title="Data model" icon="database" href="/schema">
    The cross-platform StationRules and Track contract.
  </Card>
  <Card title="Development" icon="code" href="/development">
    Workspace setup, testing, and the contribution workflow.
  </Card>
</CardGroup>

## Quick start

```bash
git clone https://github.com/scohoe/ownfm.git
cd ownfm
cp .env.example .env   # edit as needed
docker compose up -d --build
```

Then open `http://<host>:4550`. See [Deployment](/deployment) for the full
guide, including the first-run walkthrough.

<Info>
  These docs live in the `docs/` folder of the repository. Every push to the
  default branch refreshes the live site automatically — no build step required.
</Info>
