# OwnFM

**24/7 personal radio stations built from your own media server.**

OwnFM connects to your Navidrome/Subsonic, Jellyfin, or Plex server and turns your
music library into real radio stations you create — genre groupings, artists,
decades, custom mixes with weights — then runs them 24/7 in two modes:

- **Broadcast** — each station becomes a shared Icecast MP3 stream (like AzuraCast
  gives you). Everyone tuned in hears the same thing. Works in any web player, VLC,
  Sonos, hardware internet radios, and cars.
- **Personal** — an endless, non-repeating personal timeline per listener
  (like Plexamp radio), in OwnFM's built-in web player and the Android app
  (phone + Android TV), which also runs **standalone** — logging in directly to
  your media servers with no host server needed.

> Status: **in development** — see [docs/plan.md](docs/plan.md) for the roadmap.

## Repository layout

| Path | Purpose | Milestone |
|---|---|---|
| `server/` | Backend: connectors, scheduler, API | M1+ |
| `engine/` | Liquidsoap + Icecast broadcast sidecars & glue | M2 |
| `web/` | Built-in web player UI | M3 |
| `android/` | Kotlin app: phone + Android TV (connected & standalone) | M6 |
| `docs/` | schemas, API docs, setup guide | ongoing |

## Prior art we stand on / diverge from

- [AzuraCast](https://azuracast.com) — the engine pattern (Liquidsoap + Icecast) but file-based; OwnFM reads live from your media server instead.
- [Navidrome](https://navidrome.org) / OpenSubsonic — first-class connector.
- Plexamp / Octo / SUB/WAVE — UX targets for personal emulation and broadcast identity, each locked to one ecosystem. OwnFM spans them.

## Contributing

Conventional Commits, PRs against `main` — see [CONTRIBUTING.md](CONTRIBUTING.md).
Private project; license TBD (GPL-3.0 if published later).
