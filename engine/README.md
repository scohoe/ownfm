# engine/

Broadcast engine assets (land in **M2**): Liquidsoap configuration, Icecast
mount conventions, and the glue between the server scheduler and Liquidsoap
(telnet/annotations + refreshed fallback playlists).

One mount per broadcast station: `http://host:8000/<station>.mp3`, MP3 192kbps
default (bitrate configurable). Crossfades and top-of-hour ident hooks
(`single()` sources — reserved, disabled by default) live here.
