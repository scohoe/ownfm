#!/bin/sh
# Supervises Liquidsoap: starts it on /playlists/radio.liq and restarts it
# whenever that file changes (so new stations get a mount without manual steps).
set -u

: "${ICECAST_SOURCE_PASSWORD:?ICECAST_SOURCE_PASSWORD must be set}"

CONFIG=/playlists/radio.liq
LAST=""
LQPID=""

shutdown() {
  trap - TERM INT
  if [ -n "$LQPID" ]; then
    kill "$LQPID" 2>/dev/null || true
    wait "$LQPID" 2>/dev/null || true
  fi
  exit 0
}
trap shutdown TERM INT

while true; do
  # Wait for config to exist.
  while [ ! -f "$CONFIG" ]; do
    sleep 2
  done

  LAST=$(stat -c %Y "$CONFIG" 2>/dev/null || echo 0)

  # Start Liquidsoap in the background.
  liquidsoap "$CONFIG" &
  LQPID=$!

  # Watch for file change or process exit.
  while kill -0 "$LQPID" 2>/dev/null; do
    sleep 5
    if [ -f "$CONFIG" ]; then
      CUR=$(stat -c %Y "$CONFIG" 2>/dev/null || echo 0)
      if [ "$CUR" != "$LAST" ]; then
        kill "$LQPID" 2>/dev/null || true
        wait "$LQPID" 2>/dev/null || true
        LQPID=""
        break
      fi
    fi
  done

  if [ -n "$LQPID" ]; then
    wait "$LQPID" 2>/dev/null || true
    LQPID=""
  fi
  sleep 2
done
