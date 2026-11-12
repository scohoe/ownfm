settings.log.level.set(3)

# Station: bmo-tester
music_bmo_tester = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/bmo-tester.m3u")
radio_bmo_tester = music_bmo_tester
radio_bmo_tester = fallback([radio_bmo_tester, blank()])
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="bmo-tester.mp3", name="OwnFM bmo-tester", radio_bmo_tester)

# Station: jazz-radio
music_jazz_radio = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/jazz-radio.m3u")
radio_jazz_radio = music_jazz_radio
radio_jazz_radio = fallback([radio_jazz_radio, blank()])
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="jazz-radio.mp3", name="OwnFM jazz-radio", radio_jazz_radio)

# Station: test-1
music_test_1 = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/test-1.m3u")
radio_test_1 = music_test_1
radio_test_1 = fallback([radio_test_1, blank()])
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="test-1.mp3", name="OwnFM test-1", radio_test_1)
