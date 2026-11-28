settings.log.level.set(3)
settings.request.timeout.set(120.)
settings.http.normalize_url.set(false)

# Default single-station config. OwnFM regenerates /playlists/radio.liq with one
# output per active broadcast station as soon as the server starts.
music = playlist(mode="normal", reload=0, reload_mode="watch", "/playlists/station.m3u")
radio = mksafe(music)
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password=environment.get('ICECAST_SOURCE_PASSWORD'), mount="station.mp3", name="OwnFM", radio)
