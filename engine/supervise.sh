#!/bin/sh
# Supervises Liquidsoap: starts it on /playlists/radio.liq and restarts it
# whenever that file changes (so new stations get a mount without manual steps).
CONFIG=/playlists/radio.liq
LAST=""

while true; do
  # wait for config to exist
  while [ ! -f "$CONFIG" ]; do
    sleep 2
  done

  LAST=$(stat -c %Y "$CONFIG" 2>/dev/null || echo 0)

  # start liquidsoap in the background
  liquidsoap "$CONFIG" &
  LQPID=$!

  # watch for file change or process exit
  while kill -0 "$LQPID" 2>/dev/null; do
    sleep 5
    if [ -f "$CONFIG" ]; then
      CUR=$(stat -c %Y "$CONFIG" 2>/dev/null || echo 0)
      if [ "$CUR" != "$LAST" ]; then
        kill "$LQPID" 2>/dev/null
        wait "$LQPID" 2>/dev/null
        break
      fi
    fi
  done

  sleep 2
done