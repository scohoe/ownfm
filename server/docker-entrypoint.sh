#!/bin/sh
set -eu

# New named volumes inherit the image's node:node ownership, but volumes created
# by older root-run images stay root-owned and cannot be written by the runtime
# user. Repair them before dropping privileges.
if [ "$(id -u)" = "0" ]; then
  chown -R node:node /data /playlists
  exec su-exec node "$@"
fi

exec "$@"
