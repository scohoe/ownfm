#!/usr/bin/env bash
# Regenerate engine/radio.liq for a set of broadcast stations.
# Usage: engine/rebuild-liq.sh [stations.json] [output.liq]
#   stations.json: array of { "slug": "rock-radio" }  (default: /playlists/stations.json)
set -euo pipefail

STATIONS_FILE="${1:-/playlists/stations.json}"
OUT="${2:-/playlists/radio.liq}"

if [ ! -f "$STATIONS_FILE" ]; then
  echo "No stations file at $STATIONS_FILE; writing single-station default." >&2
  cat > "$OUT" <<'EOF'
settings.log.level.set(3)
settings.request.timeout.set(120.)
settings.http.normalize_url.set(false)
music = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/station.m3u")
radio = mksafe(music)
output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password=environment.get('ICECAST_SOURCE_PASSWORD'), mount="station.mp3", name="OwnFM", radio)
EOF
  exit 0
fi

python3 - "$STATIONS_FILE" "$OUT" <<'PYEOF'
import json, re, sys
stations_file, out = sys.argv[1], sys.argv[2]
with open(stations_file) as f:
    stations = json.load(f)

def varname(slug):
    v = re.sub(r'[^A-Za-z0-9_]', '_', slug)
    if not v or v[0].isdigit():
        v = 's_' + v
    return v

lines = ['settings.log.level.set(3)', 'settings.request.timeout.set(120.)', 'settings.http.normalize_url.set(false)', '']
password_expr = "environment.get('ICECAST_SOURCE_PASSWORD')"
for s in stations:
    slug = s['slug']
    v = varname(slug)
    lines.append(f'# Station: {slug}')
    lines.append(f'music_{v} = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/{slug}.m3u")')
    lines.append(f'radio_{v} = mksafe(music_{v})')
    lines.append(f'output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password={password_expr}, mount="{slug}.mp3", name="OwnFM {slug}", radio_{v})')
    lines.append('')

with open(out, 'w') as f:
    f.write('\n'.join(lines))
print(f'Wrote {out} ({len(stations)} stations)')
PYEOF