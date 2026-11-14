settings.log.level.set(3)
settings.request.timeout.set(120.)
settings.http.normalize_url.set(false)

# Station: s
music_s = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/s.m3u")
radio_s = mksafe(music_s)
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="s.mp3", name="OwnFM s", radio_s)

