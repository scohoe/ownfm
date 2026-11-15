# android/

OwnFM Android app (landed scaffold in **M6**): Kotlin, Jetpack Compose (+ Compose TV),
Media3/ExoPlayer, minSdk 26. Ships for phone **and** Android TV (focus-based UI).

Two modes:

1. **Standalone** (default survival kit without the host server): logs in
   *directly* to Subsonic/Jellyfin (Plex OAuth next), runs the personal-mode
   scheduler locally in Kotlin — same `StationRules` schema as the server —
   and streams straight from the media server. Personal mode only (broadcast
   needs the server's Liquidsoap/Icecast).
2. **Connected**: attaches to an OwnFM server (URL + login) — same UI backed by
   the server API; can create stations and tune into broadcast streams too.

Casting: stations can be cast to Google Cast / Chromecast-capable devices via the
cast button in the top bar. Playback uses Media3 CastPlayer so local and cast
playback share one player instance.

Expectations: gapless background playback with a sticky notification, artwork
caching, bitrate caps on cellular, battery-exemption guidance for 24/7 sessions.

## Dev

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

Open `android/` in Android Studio for the best experience.

## Docs

- Schema (must stay in sync): [docs/schema.md](../docs/schema.md)
- Top-level [README.md](../README.md)
