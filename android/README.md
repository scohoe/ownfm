# android/

OwnFM Android app: Kotlin, Jetpack Compose (+ Compose TV), Media3, minSdk 26.
The project includes phone and Android TV launcher/banner resources.

## Current mode status

### Connected — basic scaffold

- Server URL + username/password login with persisted token/preferences.
- Station list and basic broadcast/personal URL selection.
- Personal playback currently requests one track; there is no endless queue.
- Google Cast button/options and expanded-control activity are present.
- `PlaybackManager` constructs only a `CastPlayer`. Local ExoPlayer, background
  playback, notification controls, and the declared playback service are not
  wired yet.
- Station creation and full TV/Leanback parity are not implemented.

### Standalone — in progress

Direct media-server login and on-device scheduling are not shipped. The current
Subsonic resolver is limited, Jellyfin is a stub, Plex throws unsupported, the
in-memory scheduler is unwired, and the playback service is empty. Broadcast
mode always requires the OwnFM server and Liquidsoap/Icecast stack.

## Dev

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

On Windows PowerShell, use `.\gradlew.bat`. Open `android/` in Android Studio for
device runs and Compose previews. Compilation targets JDK 17.

There are no Android unit or instrumentation tests in the current tree.

## Docs

- [Shared schema](../docs/schema.md)
- [Project status](../docs/status.md)
- [Top-level README](../README.md)
