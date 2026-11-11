# Registering OwnFM broadcasts in Plex / Jellyfin (M5)

OwnFM broadcasts are standard Icecast MP3 streams: `http://<ownfm-host>:8000/<station>.mp3`.

## Jellyfin — Internet radio via M3U tuner

1. In Jellyfin, go to **Dashboard → Live TV → Tuner Devices → Add**.
2. Choose **M3U Tuner** and paste the M3U URL from OwnFM:
   `http://<ownfm-host>:4550/api/stations/<stationId>/m3u`
   (or paste the raw stream URL).
3. The station appears under Live TV → Channels and in compatible clients (e.g. Finamp) as a radio channel.

## Plex — Live TV tuner (M3U)

1. In Plex, **Settings → Live TV & DVR → Set Up Plex DVR** → **Have an antenna? No, I don't** → paste the M3U URL.
2. Use `http://<ownfm-host>:4550/api/stations/<stationId>/m3u`.
3. The broadcast appears as a channel in Plex clients.

## Subsonic / OpenSubsonic clients

OwnFM speaks a minimal OpenSubsonic subset at `/rest/*`, so broadcast stations
show up under **Internet Radio** in apps like Feishin, Ultrasonic, Amperfy, etc.
Point the client at `http://<ownfm-host>:4550` with your OwnFM admin credentials.

## Notes

- The stream is a shared timeline: every listener hears the same thing.
- For personal (non-broadcast) stations, use the built-in web player or Android app.
- Media-server stream URLs must be reachable from the Liquidsoap container for
  the broadcast to have audio.
