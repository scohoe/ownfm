#!/usr/bin/env bash
# Regenerate engine/radio.liq for a set of broadcast stations.
# Usage: engine/rebuild-liq.sh [stations.json]
#   stations.json: array of { "slug": "rock-radio" }  (default: /playlists/stations.json)
set -euo pipefail

STATIONS_FILE="${1:-/playlists/stations.json}"
OUT="${2:-/radio.liq}"

if [ ! -f "$STATIONS_FILE" ]; then
  echo "No stations file at $STATIONS_FILE; writing single-station default." >&2
  cat > "$OUT" <<'EOF'
settings.log.level.set(3)
music = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/station.m3u")
radio = crossfade(start_next=3., fade_out=3., fade_in=1., music)
radio = fallback(track_sensitive=false, [radio, blank()])
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="station.mp3", name="OwnFM", radio)
EOF
  exit 0
fi

{
  echo 'settings.log.level.set(3)'
  echo ''
  # one source + output per station
  jq -r '.[].slug' "$STATIONS_FILE" | while read -r slug; do
    echo "# Station: $slug"
    echo "music_${slug} = playlist(mode=\"normal\", reload=60, reload_mode=\"watch\", \"/playlists/${slug}.m3u\")"
    echo "radio_${slug} = music_${slug}"
    echo "radio_${slug} = fallback([radio_${slug}, blank()])"
    echo "output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host=\"icecast\", port=8000, password=\"hackme\", mount=\"${slug}.mp3\", name=\"OwnFM ${slug}\", radio_${slug})"
    echo ''
  done
} > "$OUT"

echo "Wrote $OUT"
