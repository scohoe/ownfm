#!/usr/bin/env bash
# Exercise the complete OwnFM Compose stack using isolated images and credentials.
set -euo pipefail

if (( $# > 2 )); then
  echo "usage: bash scripts/smoke-stack.sh [compose-file] [local|release]" >&2
  exit 2
fi

compose_file="${1:-docker-compose.yml}"
mode="${2:-local}"
case "$mode" in
  local|release) ;;
  *)
    echo "usage: bash scripts/smoke-stack.sh [compose-file] [local|release]" >&2
    exit 2
    ;;
esac

project="ownfm-smoke-stack"
compose=(docker compose -f "$compose_file" -p "$project")

export SERVER_PORT="14550"
export ICECAST_PORT="18000"
export ADMIN_USER="ownfm-smoke-admin"
export ADMIN_PASSWORD="ownfm-stack-admin-9Qv7Lm2X"
export JWT_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
export BROADCAST_PROXY_SECRET="fedcba9876543210fedcba9876543210fedcba98"
export ICECAST_SOURCE_PASSWORD="ownfm-stack-source-4Rk8Zp1N"
export ICECAST_ADMIN_PASSWORD="ownfm-stack-icecast-admin-6Ht3Wq5S"
export CREDENTIALS_ENCRYPTION_KEY="MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
export ICECAST_PUBLIC_URL="http://localhost:${ICECAST_PORT}"

if [ "$mode" = "local" ]; then
  export OWNFM_SERVER_IMAGE="ownfm-server:ci"
  export OWNFM_ICECAST_IMAGE="ownfm-icecast:ci"
  export OWNFM_LIQUIDSOAP_IMAGE="ownfm-liquidsoap:ci"
else
  export OWNFM_VERSION="${OWNFM_VERSION:-0.1.0}"
fi

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    "${compose[@]}" logs --tail=30 --no-color >&2 || true
  fi
  "${compose[@]}" down -v >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [ "$mode" = "release" ]; then
  "${compose[@]}" pull
fi
"${compose[@]}" up -d --no-build --wait --wait-timeout 90

health=$(curl --fail --silent --show-error "http://localhost:${SERVER_PORT}/healthz")
node -e '
const assert = (condition, message) => { if (!condition) throw new Error(message); };
try {
  const health = JSON.parse(process.argv[1]);
  assert(health.ok === true, "ok must be true");
  assert(health.openMode === false, "openMode must be false");
  assert(health.version === "0.1.0", `unexpected version: ${health.version}`);
} catch (error) {
  console.error(`Health check failed: ${error.message}`);
  process.exit(1);
}
' "$health"

icecast_status="000"
for ((attempt = 0; attempt < 30; attempt++)); do
  icecast_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --user "admin:${ICECAST_ADMIN_PASSWORD}" \
    "http://localhost:${ICECAST_PORT}/admin/stats" || true)
  if [ "$icecast_status" = "200" ]; then
    break
  fi
  sleep 1
done
if [ "$icecast_status" != "200" ]; then
  echo "Icecast admin stats did not return HTTP 200 with the configured password" >&2
  exit 1
fi

radio_config=""
for ((attempt = 0; attempt < 30; attempt++)); do
  if radio_config=$("${compose[@]}" exec -T server node -e "process.stdout.write(require('node:fs').readFileSync('/playlists/radio.liq', 'utf8'))" 2>/dev/null) \
    && [[ "$radio_config" == *"environment.get('ICECAST_SOURCE_PASSWORD')"* ]]; then
    break
  fi
  sleep 1
done
if [[ "$radio_config" != *"environment.get('ICECAST_SOURCE_PASSWORD')"* ]]; then
  echo "Liquidsoap config is missing or does not read ICECAST_SOURCE_PASSWORD from the environment" >&2
  exit 1
fi
if [[ "$radio_config" == *"$ICECAST_SOURCE_PASSWORD"* ]]; then
  echo "Liquidsoap config contains the plaintext Icecast source password" >&2
  exit 1
fi

echo "Stack smoke test passed ($mode): health, Icecast auth, and Liquidsoap config."
