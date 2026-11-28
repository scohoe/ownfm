#!/bin/sh
# Render the read-only Icecast template with runtime credentials, then start
# Icecast as its service account. The upstream entrypoint uses unescaped sed
# substitutions and shell tracing, which can break XML or leak passwords.
set -eu

: "${ICECAST_SOURCE_PASSWORD:?ICECAST_SOURCE_PASSWORD must be set}"
: "${ICECAST_ADMIN_PASSWORD:?ICECAST_ADMIN_PASSWORD must be set}"
: "${ICECAST_HOSTNAME:?ICECAST_HOSTNAME must be set}"

is_placeholder_secret() {
  normalized=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | tr -d ' _-')
  case "$normalized" in
    ""|admin|password|hackme|changeme|replaceme|default|placeholder|replacewith*|your*)
      return 0
      ;;
  esac
  return 1
}

if is_placeholder_secret "$ICECAST_SOURCE_PASSWORD"; then
  echo "ICECAST_SOURCE_PASSWORD must not be empty, default, or a placeholder" >&2
  exit 1
fi
if is_placeholder_secret "$ICECAST_ADMIN_PASSWORD"; then
  echo "ICECAST_ADMIN_PASSWORD must not be empty, default, or a placeholder" >&2
  exit 1
fi

TEMPLATE=/tmp/ownfm-icecast.xml
CONFIG=/etc/icecast.xml
TMP_CONFIG=$(mktemp /tmp/ownfm-icecast.XXXXXX)
trap 'rm -f "$TMP_CONFIG"' EXIT HUP INT TERM

awk '
function xml_escape(value, result, i, char) {
  result = ""
  for (i = 1; i <= length(value); i++) {
    char = substr(value, i, 1)
    if (char == "&") result = result "&amp;"
    else if (char == "<") result = result "&lt;"
    else if (char == ">") result = result "&gt;"
    else if (char == "\"") result = result "&quot;"
    else result = result char
  }
  return result
}
BEGIN {
  source_password = xml_escape(ENVIRON["ICECAST_SOURCE_PASSWORD"])
  admin_password = xml_escape(ENVIRON["ICECAST_ADMIN_PASSWORD"])
  hostname = xml_escape(ENVIRON["ICECAST_HOSTNAME"])
}
/<source-password>/ { print "<source-password>" source_password "</source-password>"; next }
/<relay-password>/ { print "<relay-password>" source_password "</relay-password>"; next }
/<admin-password>/ { print "<admin-password>" admin_password "</admin-password>"; next }
/<hostname>/ { print "<hostname>" hostname "</hostname>"; next }
{ print }
' "$TEMPLATE" > "$TMP_CONFIG"

cat "$TMP_CONFIG" > "$CONFIG"
chmod 640 "$CONFIG"
rm -f "$TMP_CONFIG"
trap - EXIT HUP INT TERM

exec icecast -c "$CONFIG"
