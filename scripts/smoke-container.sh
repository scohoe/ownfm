#!/usr/bin/env bash
# Boot the production image with auth enabled and verify its core HTTP surfaces.
set -euo pipefail

IMAGE="${1:?usage: scripts/smoke-container.sh <image>}"
NAME="ownfm-smoke-$$"

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    docker logs "$NAME" 2>&1 || true
  fi
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

if invalid_output=$(docker run --rm --env NODE_ENV=production "$IMAGE" 2>&1); then
  echo "Production image unexpectedly started without required secrets" >&2
  exit 1
fi
case "$invalid_output" in
  *"Invalid production configuration"*) ;;
  *) echo "Production image failed for an unexpected reason: $invalid_output" >&2; exit 1 ;;
esac

docker run --detach --name "$NAME" \
  --env NODE_ENV=production \
  --env SERVER_PORT=4550 \
  --env ADMIN_USER=admin \
  --env ADMIN_PASSWORD=smoke-test-password \
  --env JWT_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
  --env BROADCAST_PROXY_SECRET=fedcba9876543210fedcba9876543210fedcba98 \
  --env CREDENTIALS_ENCRYPTION_KEY=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY= \
  --env ICECAST_SOURCE_PASSWORD=smoke-source-password \
  --env ICECAST_ADMIN_PASSWORD=smoke-admin-password \
  "$IMAGE" >/dev/null

for _ in $(seq 1 30); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$NAME" 2>/dev/null || true)
  if [ "$status" = "healthy" ]; then
    break
  fi
  if [ "$status" = "unhealthy" ]; then
    echo "Container became unhealthy before becoming ready" >&2
    exit 1
  fi
  sleep 2
done

if [ "$(docker inspect --format '{{.State.Health.Status}}' "$NAME")" != "healthy" ]; then
  echo "Container did not become healthy within 60 seconds" >&2
  exit 1
fi

process_user=$(docker exec "$NAME" ps -o user=,pid=,comm= | awk '$2 == 1 { print $1 }')
if [ "$process_user" != "node" ]; then
  echo "Production image must run as the node user" >&2
  exit 1
fi

docker exec -i "$NAME" node --input-type=module <<'NODE'
const base = `http://127.0.0.1:${process.env.SERVER_PORT || 4550}`;
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const health = await fetch(`${base}/healthz`);
assert(health.ok, `/healthz returned ${health.status}`);
const healthBody = await health.json();
assert(healthBody.ok === true && healthBody.openMode === false, "production health check must report authenticated mode");

const page = await fetch(`${base}/`);
assert(page.ok, `web UI returned ${page.status}`);
assert((await page.text()).includes('id="root"'), "web UI bundle was not served");

const unauthorized = await fetch(`${base}/api/settings`);
assert(unauthorized.status === 401, `unauthenticated settings request returned ${unauthorized.status}, expected 401`);
const proxy = await fetch(`${base}/api/proxy/stream?url=${encodeURIComponent("http://127.0.0.1:1/private")}`);
assert(proxy.status === 401, `unauthenticated proxy request returned ${proxy.status}, expected 401`);

const login = await fetch(`${base}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: "admin", password: "smoke-test-password" }),
});
assert(login.ok, `login returned ${login.status}`);
const { token } = await login.json();
assert(typeof token === "string" && token.length > 0, "login did not return a token");

const settings = await fetch(`${base}/api/settings`, { headers: { authorization: `Bearer ${token}` } });
assert(settings.ok, `authenticated settings request returned ${settings.status}`);

const connection = await fetch(`${base}/api/connections`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
  body: JSON.stringify({
    type: "subsonic",
    name: "Encryption smoke test",
    baseUrl: "http://media.example",
    auth: { username: "smoke-media-user", password: "smoke-media-secret" },
  }),
});
assert(connection.status === 201, `connection create returned ${connection.status}`);
const connectionBody = await connection.json();
assert(!connectionBody.auth || Object.keys(connectionBody.auth).length === 0, "connection API exposed credentials");
const { DatabaseSync } = await import("node:sqlite");
const db = new DatabaseSync(process.env.DATABASE_PATH);
const stored = db.prepare("SELECT auth_json FROM connections WHERE id=?").get(connectionBody.id);
db.close();
assert(stored?.auth_json.startsWith("ownfm-enc:v1:"), "connection credentials were not encrypted at rest");
assert(!stored.auth_json.includes("smoke-media-secret"), "ciphertext contained the plaintext credential");

for (let i = 0; i < 5; i++) {
  const failed = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "smoke-limited-user", password: "wrong-password" }),
  });
  assert(failed.status === 401, `failed login ${i + 1} returned ${failed.status}, expected 401`);
}
const limited = await fetch(`${base}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: "smoke-limited-user", password: "wrong-password" }),
});
assert(limited.status === 429, `throttled login returned ${limited.status}, expected 429`);
assert(Number(limited.headers.get("retry-after")) > 0, "throttled login did not return Retry-After");
console.log("Container smoke test passed: health, web UI, authentication, throttling, credential encryption, and protected API.");
NODE
