import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

const CREDENTIALS_ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

function productionEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "production",
    ADMIN_PASSWORD: "correct horse battery staple",
    JWT_SECRET: "production-jwt-secret-0123456789-abcdef",
    ICECAST_ADMIN_PASSWORD: "icecast-admin-7f3c9a",
    ICECAST_SOURCE_PASSWORD: "icecast-source-2b8d6e",
    BROADCAST_PROXY_SECRET: "broadcast-proxy-secret-0123456789abcdef",
    CREDENTIALS_ENCRYPTION_KEY,
    ...overrides,
  };
}

describe("configuration validation", () => {
  it("keeps open mode and development defaults outside production", () => {
    const config = loadConfig({ NODE_ENV: "development" });

    expect(config.adminPassword).toBe("");
    expect(config.jwtSecret).toBe("ownfm-dev-secret-change-me");
    expect(config.icecastAdminPassword).toBe("admin");
    expect(config.icecastSourcePassword).toBe("hackme");
    expect(config.broadcastProxySecret).toBe("");
    expect(config.credentialsEncryptionKey).toBe("");
    expect(config.loginRateLimitMaxAttempts).toBe(5);
    expect(config.loginRateLimitWindowSec).toBe(900);
    expect(config.trustProxy).toBe(false);
    expect(config.port).toBe(4550);
    expect(config.playlistRefreshMinutes).toBe(10);
    expect(config.jwtTtlSec).toBe(604800);
  });

  it("accepts a complete production configuration", () => {
    const config = loadConfig(productionEnv({
      SERVER_PORT: "4551",
      JWT_TTL_SEC: "3600",
      PLAYLIST_REFRESH_MINUTES: "5",
      LOGIN_RATE_LIMIT_MAX_ATTEMPTS: "7",
      LOGIN_RATE_LIMIT_WINDOW_SEC: "120",
      TRUST_PROXY: "1",
    }));

    expect(config.port).toBe(4551);
    expect(config.serverInternalUrl).toBe("http://localhost:4551");
    expect(config.jwtTtlSec).toBe(3600);
    expect(config.playlistRefreshMinutes).toBe(5);
    expect(config.credentialsEncryptionKey).toBe(CREDENTIALS_ENCRYPTION_KEY);
    expect(config.loginRateLimitMaxAttempts).toBe(7);
    expect(config.loginRateLimitWindowSec).toBe(120);
    expect(config.trustProxy).toBe(true);
  });

  it("fails production startup before initializing the database or listener", () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "src/index.ts"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: {
        ...process.env,
        NODE_ENV: "production",
        ADMIN_PASSWORD: "",
        JWT_SECRET: "ownfm-dev-secret-change-me",
        ICECAST_ADMIN_PASSWORD: "admin",
        ICECAST_SOURCE_PASSWORD: "hackme",
        BROADCAST_PROXY_SECRET: "",
        CREDENTIALS_ENCRYPTION_KEY: "",
      },
      encoding: "utf8",
      timeout: 10000,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Invalid production configuration");
    expect(result.stderr).toContain("ADMIN_PASSWORD");
    expect(result.stderr).toContain("JWT_SECRET");
    expect(result.stderr).toContain("ICECAST_ADMIN_PASSWORD");
    expect(result.stderr).toContain("ICECAST_SOURCE_PASSWORD");
    expect(result.stderr).toContain("BROADCAST_PROXY_SECRET");
    expect(result.stderr).toContain("CREDENTIALS_ENCRYPTION_KEY");
    expect(result.stdout).not.toContain("OwnFM server listening");
  });

  it.each(["", "   ", "admin", "password", "change-me", "your-password", "replace-with-a-strong-password"])(
    "rejects an empty or placeholder production ADMIN_PASSWORD (%j)",
    (adminPassword) => {
      expect(() => loadConfig(productionEnv({ ADMIN_PASSWORD: adminPassword }))).toThrow(/ADMIN_PASSWORD/);
    },
  );

  it.each([
    undefined,
    "ownfm-dev-secret-change-me",
    "too-short",
    "your-jwt-secret-that-is-longer-than-thirty-two-characters",
    "replace-with-a-random-secret-that-is-longer-than-thirty-two-characters",
    "<replace-with-a-random-secret>",
  ])("rejects a default, placeholder, or short production JWT_SECRET (%j)", (jwtSecret) => {
    expect(() => loadConfig(productionEnv({ JWT_SECRET: jwtSecret }))).toThrow(/JWT_SECRET/);
  });

  it("requires at least 32 characters for a non-placeholder JWT_SECRET", () => {
    expect(() => loadConfig(productionEnv({ JWT_SECRET: "a".repeat(31) }))).toThrow(/at least 32 characters/);
    expect(() => loadConfig(productionEnv({ JWT_SECRET: "a".repeat(32) }))).not.toThrow();
  });

  it.each(["", "admin", "hackme", "change_me", "your-icecast-password", "your_icecast_password"])(
    "rejects an empty or placeholder production ICECAST_ADMIN_PASSWORD (%j)",
    (password) => {
      expect(() => loadConfig(productionEnv({ ICECAST_ADMIN_PASSWORD: password }))).toThrow(/ICECAST_ADMIN_PASSWORD/);
    },
  );

  it.each(["", "hackme", "admin", "replace-me", "your-source-password"])(
    "rejects an empty or placeholder production ICECAST_SOURCE_PASSWORD (%j)",
    (password) => {
      expect(() => loadConfig(productionEnv({ ICECAST_SOURCE_PASSWORD: password }))).toThrow(/ICECAST_SOURCE_PASSWORD/);
    },
  );

  it.each(["", "replace-me", "your-proxy-secret", "too-short"])(
    "rejects an empty, placeholder, or short production BROADCAST_PROXY_SECRET (%j)",
    (secret) => {
      expect(() => loadConfig(productionEnv({ BROADCAST_PROXY_SECRET: secret }))).toThrow(/BROADCAST_PROXY_SECRET/);
    },
  );

  it.each([
    undefined,
    "",
    "   ",
    "not-base64",
    Buffer.alloc(31, 0x11).toString("base64"),
    Buffer.alloc(33, 0x11).toString("base64"),
    `${CREDENTIALS_ENCRYPTION_KEY.slice(0, -2)}Z=`,
  ])("rejects a missing or invalid production CREDENTIALS_ENCRYPTION_KEY (%j)", (key) => {
    expect(() => loadConfig(productionEnv({ CREDENTIALS_ENCRYPTION_KEY: key }))).toThrow(/CREDENTIALS_ENCRYPTION_KEY/);
  });

  it("rejects an oversized broadcast proxy capability", () => {
    expect(() => loadConfig(productionEnv({ BROADCAST_PROXY_SECRET: "a".repeat(513) }))).toThrow(/at most 512/);
  });

  it("reports all production secret problems without echoing secret values", () => {
    const marker = "<private-placeholder-value>";
    let message = "";
    try {
      loadConfig(productionEnv({
        ADMIN_PASSWORD: marker,
        JWT_SECRET: marker,
        ICECAST_ADMIN_PASSWORD: marker,
        ICECAST_SOURCE_PASSWORD: marker,
        BROADCAST_PROXY_SECRET: marker,
        CREDENTIALS_ENCRYPTION_KEY: marker,
      }));
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain("ADMIN_PASSWORD");
    expect(message).toContain("JWT_SECRET");
    expect(message).toContain("ICECAST_ADMIN_PASSWORD");
    expect(message).toContain("ICECAST_SOURCE_PASSWORD");
    expect(message).toContain("BROADCAST_PROXY_SECRET");
    expect(message).toContain("CREDENTIALS_ENCRYPTION_KEY");
    expect(message).not.toContain(marker);
  });

  it.each([
    ["SERVER_PORT", "0"],
    ["SERVER_PORT", "65536"],
    ["SERVER_PORT", "1.5"],
    ["SERVER_PORT", "not-a-number"],
    ["PORT", ""],
    ["PLAYLIST_REFRESH_MINUTES", "0"],
    ["PLAYLIST_REFRESH_MINUTES", "-1"],
    ["PLAYLIST_REFRESH_MINUTES", "Infinity"],
    ["JWT_TTL_SEC", "0"],
    ["JWT_TTL_SEC", "1.5"],
    ["JWT_TTL_SEC", "12seconds"],
    ["LOGIN_RATE_LIMIT_MAX_ATTEMPTS", "0"],
    ["LOGIN_RATE_LIMIT_MAX_ATTEMPTS", "101"],
    ["LOGIN_RATE_LIMIT_MAX_ATTEMPTS", "1.5"],
    ["LOGIN_RATE_LIMIT_MAX_ATTEMPTS", "not-a-number"],
    ["LOGIN_RATE_LIMIT_WINDOW_SEC", "0"],
    ["LOGIN_RATE_LIMIT_WINDOW_SEC", "86401"],
    ["LOGIN_RATE_LIMIT_WINDOW_SEC", "1.5"],
    ["LOGIN_RATE_LIMIT_WINDOW_SEC", "12seconds"],
  ])("rejects invalid numeric config %s=%j", (name, value) => {
    expect(() => loadConfig({ NODE_ENV: "test", [name]: value })).toThrow(new RegExp(name));
  });

  it.each(["", "yes", "TRUE", "2"])("rejects invalid TRUST_PROXY=%j", (value) => {
    expect(() => loadConfig({ NODE_ENV: "test", TRUST_PROXY: value })).toThrow(/TRUST_PROXY/);
  });

  it.each([
    ["true", true],
    ["1", true],
    ["false", false],
    ["0", false],
  ] as const)("accepts TRUST_PROXY=%j as %j", (value, expected) => {
    expect(loadConfig({ NODE_ENV: "test", TRUST_PROXY: value }).trustProxy).toBe(expected);
  });

  it("derives database and playlist paths from DATA_DIR unless explicitly overridden", () => {
    const derived = loadConfig({ NODE_ENV: "test", DATA_DIR: "/srv/ownfm" });
    expect(derived.dbPath).toBe(join("/srv/ownfm", "ownfm.sqlite"));
    expect(derived.playlistDir).toBe(join("/srv/ownfm", "playlists"));

    const explicit = loadConfig({
      NODE_ENV: "test",
      DATA_DIR: "/srv/ownfm",
      DATABASE_PATH: "/db/custom.sqlite",
      PLAYLIST_DIR: "/playlists/custom",
    });
    expect(explicit.dbPath).toBe("/db/custom.sqlite");
    expect(explicit.playlistDir).toBe("/playlists/custom");
  });

  it("uses PORT when SERVER_PORT is absent and strips trailing URL slashes", () => {
    const config = loadConfig({ NODE_ENV: "test", PORT: "4600", ICECAST_PUBLIC_URL: "http://radio.example///" });

    expect(config.port).toBe(4600);
    expect(config.serverInternalUrl).toBe("http://localhost:4600");
    expect(config.icecastPublicUrl).toBe("http://radio.example");
    expect(config.icecastInternalUrl).toBe("http://radio.example");
  });
});
