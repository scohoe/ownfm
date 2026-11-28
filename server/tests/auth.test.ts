import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { SignJWT } from "jose";
import { buildApp, type AppOptions } from "../src/app.js";
import { issueToken } from "../src/auth.js";
import { config } from "../src/config.js";

const ADMIN_PASSWORD = "test-admin-passphrase";
const originalConfig = { ...config };

function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

const protectedRoutes = [
  { method: "GET" as const, url: "/api/settings", adminStatus: 200 },
  { method: "PATCH" as const, url: "/api/settings", payload: { player: { defaultVolume: 0.4 } }, adminStatus: 200 },
  { method: "POST" as const, url: "/api/settings/reset", adminStatus: 200 },
  { method: "GET" as const, url: "/api/users", adminStatus: 200 },
  {
    method: "POST" as const,
    url: "/api/users",
    payload: { username: "new-user", password: "new-user-password", role: "user" },
    adminStatus: 201,
  },
  { method: "PATCH" as const, url: "/api/users/:id", payload: { role: "user" }, adminStatus: 200 },
  { method: "DELETE" as const, url: "/api/users/:id", adminStatus: 204 },
];

describe("authentication and admin authorization", () => {
  let app: FastifyInstance | undefined;

  async function startApp(
    adminPassword: string = ADMIN_PASSWORD,
    connectorFactory?: AppOptions["connectorFactory"],
  ): Promise<FastifyInstance> {
    config.adminUser = "admin";
    config.adminPassword = adminPassword;
    config.jwtTtlSec = 3600;
    config.broadcastProxySecret = "test-broadcast-proxy-secret";
    config.loginRateLimitMaxAttempts = 5;
    config.loginRateLimitWindowSec = 900;
    app = buildApp({ dbPath: ":memory:", cacheTracks: false, connectorFactory });
    await app.ready();
    return app;
  }

  async function targetUserUrl(server: FastifyInstance, url: string, adminToken: string): Promise<string> {
    if (!url.includes(":id")) return url;
    const created = await server.inject({
      method: "POST",
      url: "/api/users",
      headers: bearer(adminToken),
      payload: { username: "target-user", password: "target-user-password", role: "user" },
    });
    expect(created.statusCode).toBe(201);
    return url.replace(":id", created.json().id);
  }

  beforeEach(() => {
    app = undefined;
  });

  afterEach(async () => {
    if (app) await app.close();
    Object.assign(config, originalConfig);
  });

  it.each(protectedRoutes)("protects $method $url with 401/403 and allows admins", async (route) => {
    const server = await startApp();
    const adminToken = await issueToken("admin", "admin");
    // A username of "admin" must not grant admin privileges without the admin role.
    const userToken = await issueToken("admin", "user");
    const url = await targetUserUrl(server, route.url, adminToken);

    const missing = await server.inject({ method: route.method, url });
    expect(missing.statusCode).toBe(401);
    expect(missing.json().error).toBe("missing bearer token");

    const invalid = await server.inject({ method: route.method, url, headers: bearer("not-a-jwt") });
    expect(invalid.statusCode).toBe(401);
    expect(invalid.json().error).toBe("invalid or expired token");

    const ordinaryUser = await server.inject({
      method: route.method,
      url,
      headers: bearer(userToken),
      ...(route.payload ? { payload: route.payload } : {}),
    });
    expect(ordinaryUser.statusCode).toBe(403);
    expect(ordinaryUser.json().error).toBe("admin access required");

    const admin = await server.inject({
      method: route.method,
      url,
      headers: bearer(adminToken),
      ...(route.payload ? { payload: route.payload } : {}),
    });
    expect(admin.statusCode).toBe(route.adminStatus);
  });

  it("still allows ordinary authenticated users on non-admin routes", async () => {
    const server = await startApp();
    const userToken = await issueToken("listener", "user");

    const response = await server.inject({ method: "GET", url: "/api/connections", headers: bearer(userToken) });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it("restricts connection administration to admins while allowing read-only library metadata", async () => {
    const server = await startApp(ADMIN_PASSWORD, () => ({
      type: "subsonic",
      test: async () => ({ ok: true }),
      getLibraryMeta: async () => ({ genres: [], decades: [], playlists: [] }),
      resolvePool: async () => [],
      streamUrl: (track) => track.playUrl,
    }));
    const userToken = await issueToken("listener", "user");
    const payload = { type: "subsonic", name: "media", baseUrl: "http://media.example", auth: { username: "u", password: "p" } };

    const denied = await server.inject({ method: "POST", url: "/api/connections", headers: bearer(userToken), payload });
    expect(denied.statusCode).toBe(403);

    const adminToken = await issueToken("admin", "admin");
    const created = await server.inject({ method: "POST", url: "/api/connections", headers: bearer(adminToken), payload });
    expect(created.statusCode).toBe(201);
    const id = created.json().id;
    expect(created.body).not.toContain('"password"');

    const listed = await server.inject({ method: "GET", url: "/api/connections", headers: bearer(userToken) });
    expect(listed.statusCode).toBe(200);
    expect(listed.body).not.toContain('"password"');
    const metadata = await server.inject({ method: "GET", url: `/api/connections/${id}/meta`, headers: bearer(userToken) });
    expect(metadata.statusCode).toBe(200);
  });

  it("requires the broadcast proxy capability outside open mode", async () => {
    const server = await startApp();
    const target = encodeURIComponent("http://127.0.0.1:1/private");
    const missing = await server.inject({ method: "GET", url: `/api/proxy/stream?url=${target}` });
    expect(missing.statusCode).toBe(401);
    const wrong = await server.inject({ method: "GET", url: `/api/proxy/stream?url=${target}&token=wrong` });
    expect(wrong.statusCode).toBe(401);

    const accepted = await server.inject({
      method: "GET",
      url: `/api/proxy/stream?url=${target}&token=${encodeURIComponent(config.broadcastProxySecret)}`,
    });
    // A valid capability reaches origin validation, which blocks this target.
    expect(accepted.statusCode).toBe(403);
  });

  it("throttles repeated failed logins with Retry-After", async () => {
    const server = await startApp();
    const attempt = () => server.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: "wrong-password" },
    });

    for (let i = 0; i < config.loginRateLimitMaxAttempts; i++) {
      expect((await attempt()).statusCode).toBe(401);
    }
    const limited = await attempt();
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(Number(limited.headers["retry-after"])).toBeLessThanOrEqual(config.loginRateLimitWindowSec);
    expect(limited.json().error).toBe("too many login attempts");
  });

  it("clears failed-login history after a successful login", async () => {
    const server = await startApp();
    const attempt = (password: string) => server.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password },
    });

    for (let i = 0; i < config.loginRateLimitMaxAttempts - 1; i++) {
      expect((await attempt("wrong-password")).statusCode).toBe(401);
    }
    expect((await attempt(ADMIN_PASSWORD)).statusCode).toBe(200);
    for (let i = 0; i < config.loginRateLimitMaxAttempts; i++) {
      expect((await attempt("wrong-password")).statusCode).toBe(401);
    }
  });

  it("shares throttling between API and OpenSubsonic authentication", async () => {
    const server = await startApp();
    for (let i = 0; i < config.loginRateLimitMaxAttempts - 1; i++) {
      const response = await server.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username: "admin", password: "wrong-password" },
      });
      expect(response.statusCode).toBe(401);
    }
    const restFailure = await server.inject({ method: "GET", url: "/rest/ping?u=admin&p=wrong-password" });
    expect(restFailure.statusCode).toBe(401);
    const limited = await server.inject({ method: "GET", url: "/rest/ping?u=admin&p=wrong-password" });
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(Number(limited.headers["retry-after"])).toBeLessThanOrEqual(config.loginRateLimitWindowSec);
  });

  it("returns each account's role at login and enforces that role", async () => {
    const server = await startApp();
    const adminLogin = await server.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: ADMIN_PASSWORD },
    });
    expect(adminLogin.statusCode).toBe(200);
    expect(adminLogin.json().user.role).toBe("admin");

    const created = await server.inject({
      method: "POST",
      url: "/api/users",
      headers: bearer(adminLogin.json().token),
      payload: { username: "listener", password: "listener-password", role: "user" },
    });
    expect(created.statusCode).toBe(201);

    const userLogin = await server.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "listener", password: "listener-password" },
    });
    expect(userLogin.statusCode).toBe(200);
    expect(userLogin.json().user).toEqual({ username: "listener", role: "user" });

    const denied = await server.inject({ method: "GET", url: "/api/settings", headers: bearer(userLogin.json().token) });
    expect(denied.statusCode).toBe(403);
    const allowed = await server.inject({ method: "GET", url: "/api/settings", headers: bearer(adminLogin.json().token) });
    expect(allowed.statusCode).toBe(200);
  });

  it("rejects tokens with missing or unknown roles", async () => {
    const server = await startApp();
    const secret = new TextEncoder().encode(config.jwtSecret);

    for (const role of [undefined, "moderator"]) {
      const token = await new SignJWT({ sub: "admin", ...(role ? { role } : {}) })
        .setProtectedHeader({ alg: "HS256" })
        .setExpirationTime("1h")
        .sign(secret);
      const response = await server.inject({ method: "GET", url: "/api/settings", headers: bearer(token) });
      expect(response.statusCode).toBe(401);
    }
  });

  it("keeps settings and user administration usable in open development mode", async () => {
    const server = await startApp("");

    const login = await server.inject({ method: "POST", url: "/api/auth/login" });
    expect(login.statusCode).toBe(200);
    expect(login.json().openMode).toBe(true);

    const settings = await server.inject({ method: "GET", url: "/api/settings", headers: bearer("ignored-in-open-mode") });
    expect(settings.statusCode).toBe(200);
    const users = await server.inject({ method: "GET", url: "/api/users" });
    expect(users.statusCode).toBe(200);
    expect(users.json()).toEqual([]);

    const patchSettings = await server.inject({
      method: "PATCH",
      url: "/api/settings",
      payload: { player: { defaultVolume: 0.25 } },
    });
    expect(patchSettings.statusCode).toBe(200);
    const resetSettings = await server.inject({ method: "POST", url: "/api/settings/reset" });
    expect(resetSettings.statusCode).toBe(200);

    const createAdmin = await server.inject({
      method: "POST",
      url: "/api/users",
      payload: { username: "open-admin", password: "open-admin-password", role: "admin" },
    });
    expect(createAdmin.statusCode).toBe(201);
    const createUser = await server.inject({
      method: "POST",
      url: "/api/users",
      payload: { username: "open-user", password: "open-user-password" },
    });
    expect(createUser.statusCode).toBe(201);

    const patchUser = await server.inject({
      method: "PATCH",
      url: `/api/users/${createUser.json().id}`,
      payload: { password: "updated-user-password" },
    });
    expect(patchUser.statusCode).toBe(200);
    const deleteUser = await server.inject({ method: "DELETE", url: `/api/users/${createUser.json().id}` });
    expect(deleteUser.statusCode).toBe(204);
  });

  it("prevents deleting or demoting the last admin, but permits it when another admin exists", async () => {
    const server = await startApp();
    const adminLogin = await server.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: ADMIN_PASSWORD },
    });
    const headers = bearer(adminLogin.json().token);
    const firstAdmin = (await server.inject({ method: "GET", url: "/api/users", headers })).json()[0];

    const demoteLast = await server.inject({
      method: "PATCH",
      url: `/api/users/${firstAdmin.id}`,
      headers,
      payload: { role: "user" },
    });
    expect(demoteLast.statusCode).toBe(409);
    expect(demoteLast.json().error).toBe("cannot demote the last admin");

    const deleteLast = await server.inject({ method: "DELETE", url: `/api/users/${firstAdmin.id}`, headers });
    expect(deleteLast.statusCode).toBe(409);
    expect(deleteLast.json().error).toBe("cannot delete the last admin");

    const secondAdmin = await server.inject({
      method: "POST",
      url: "/api/users",
      headers,
      payload: { username: "second-admin", password: "second-admin-password", role: "admin" },
    });
    expect(secondAdmin.statusCode).toBe(201);

    const demoteFirst = await server.inject({
      method: "PATCH",
      url: `/api/users/${firstAdmin.id}`,
      headers,
      payload: { role: "user" },
    });
    expect(demoteFirst.statusCode).toBe(200);
    expect(demoteFirst.json().role).toBe("user");

    const deleteFirst = await server.inject({ method: "DELETE", url: `/api/users/${firstAdmin.id}`, headers });
    expect(deleteFirst.statusCode).toBe(204);
    const remaining = await server.inject({ method: "GET", url: "/api/users", headers });
    expect(remaining.json().map((user: { username: string }) => user.username)).toEqual(["second-admin"]);

    const deleteRemaining = await server.inject({ method: "DELETE", url: `/api/users/${secondAdmin.json().id}`, headers });
    expect(deleteRemaining.statusCode).toBe(409);
  });
});
