# OwnFM broadcast engine — default single-station config.
# Reads /playlists/station.m3u (written by the OwnFM server) and broadcasts
# it to Icecast mount /station.mp3. Regenerate for multiple stations with
# engine/rebuild-liq.sh (see engine/README.md).

settings.log.level.set(3)

# Playlist source: reloads when the file changes on disk.
music = playlist(
  mode="normal",
  reload=60,
  reload_mode="watch",
  "/playlists/station.m3u"
)

# Smooth crossfades between tracks (disabled param name varies by version; keep simple).
radio = music

# Fallback to silence if the playlist is empty / unreadable.
radio = fallback([radio, blank()])

# Broadcast to Icecast.
output.icecast(
  %mp3(bitrate=192, samplerate=44100, stereo=true),
  host="icecast",
  port=8000,
  password="hackme",
  mount="station.mp3",
  name="OwnFM",
  description="OwnFM broadcast station",
  genre="Various",
  url="http://localhost:8000",
  radio
)
