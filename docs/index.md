---
id: intro
slug: /
title: "OwnFM"
description: "24/7 personal radio stations built from your own media server."
sidebar_label: "Introduction"
sidebar_position: 1
---

import DocsCards from '@site/src/components/DocsCards';

# OwnFM

**24/7 personal radio stations built from your own media server.**

OwnFM connects to your Navidrome/Subsonic, Jellyfin, or Plex server and turns
your music library into real radio stations you create — genre groupings,
artists, decades, custom mixes with weights — then runs them 24/7 in two modes:

- **Broadcast** — each station becomes a shared Icecast MP3 stream. Everyone
  tuned in hears the same thing, in any web player, VLC, Sonos, or car.
- **Personal** — an endless, non-repeating timeline per listener in the built-in
  web player and Android app (phone + Android TV).

:::warning[In development]

The core server, broadcast engine, web player, and Android connected mode are
available. Android standalone mode and the remaining M7 features are still in
progress.

:::

## Explore the docs

<DocsCards />

## Quick start

```bash
git clone https://github.com/scohoe/ownfm.git
cd ownfm
cp .env.example .env   # edit as needed
docker compose up -d --build
```

Then open `http://<host>:4550`. See [Deployment](./deployment.md) for the full
guide, including the first-run walkthrough.

:::note[About this site]

These pages are built with [Docusaurus](https://docusaurus.io/) from the Markdown
files in the repository's `docs/` folder. After changing the docs, run
`npm run docs:build` to generate `site/docs/`, then upload the contents of
`site/` to publish the landing page and documentation together.

:::
