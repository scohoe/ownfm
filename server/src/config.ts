import { randomUUID } from "node:crypto";
import { join } from "node:path";

export interface ServerConfig {
  port: number;
  dataDir: string;
  dbPath: string;
  playlistDir: string;
  icecastPublicUrl: string;
  icecastInternalUrl: string;
  icecastAdminPassword: string;
  serverInternalUrl: string;
  icecastSourcePassword: string;
  broadcastProxySecret: string;
  credentialsEncryptionKey: string;
  loginRateLimitMaxAttempts: number;
  loginRateLimitWindowSec: number;
  trustProxy: boolean;
  playlistRefreshMinutes: number;
  adminUser: string;
  adminPassword: string;
  jwtSecret: string;
  jwtTtlSec: number;
}

const DEFAULT_JWT_SECRET = "ownfm-dev-secret-change-me";
const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;
const MIN_PRODUCTION_PROXY_SECRET_LENGTH = 24;
const CREDENTIALS_ENCRYPTION_KEY_BYTES = 32;

const PLACEHOLDER_SECRETS = new Set([
  "admin",
  "adminpassword",
  "changeme",
  "changemenow",
  "default",
  "development",
  "dev",
  "example",
  "hackme",
  "icecast",
  "icecastpassword",
  "jwtsecret",
  "jwtsecretkey",
  "ownfm",
  "ownfmadmin",
  "ownfmdevsecretchangeme",
  "password",
  "password123",
  "placeholder",
  "replaceme",
  "replacethis",
  "secret",
  "source",
  "sourcepassword",
  "test",
  "yourjwtsecret",
  "yourjwtsecrethere",
  "yourpassword",
  "yourpasswordhere",
  "yoursecret",
]);

function isPlaceholderSecret(value: string): boolean {
  const trimmed = value.trim();
  const normalized = trimmed.toLowerCase().replace(/[\s_-]+/g, "");
  if (!normalized || PLACEHOLDER_SECRETS.has(normalized)) return true;
  if (/^(?:<[^>]*>|\[[^\]]*\]|\{[^}]*\}|x{3,}|\*{3,}|\.{3,})$/i.test(trimmed))
    return true;
  return /^(?:(?:change|replace)[-_ ](?:me|this|with)|(?:your|enter|set|example|placeholder|default|test)[-_ ]).+$/i.test(
    trimmed,
  );
}

function readInteger(
  name: string,
  rawValue: string | undefined,
  fallback: number,
  min: number,
  max?: number,
): number {
  if (rawValue === undefined) return fallback;
  const value = Number(rawValue);
  const range =
    max === undefined ? `at least ${min}` : `between ${min} and ${max}`;
  if (
    !/^\d+$/.test(rawValue) ||
    !Number.isSafeInteger(value) ||
    value < min ||
    (max !== undefined && value > max)
  ) {
    throw new Error(
      `Invalid configuration: ${name} must be an integer ${range}.`,
    );
  }
  return value;
}

function readBoolean(
  name: string,
  rawValue: string | undefined,
  fallback: boolean,
): boolean {
  if (rawValue === undefined) return fallback;
  if (rawValue === "true" || rawValue === "1") return true;
  if (rawValue === "false" || rawValue === "0") return false;
  throw new Error(`Invalid configuration: ${name} must be true or false.`);
}

/** Accept only canonical base64 for an AES-256 key (32 decoded bytes). */
export function decodeCredentialsEncryptionKey(value: string): Buffer | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const key = Buffer.from(value, "base64");
  if (
    key.length !== CREDENTIALS_ENCRYPTION_KEY_BYTES ||
    key.toString("base64") !== value
  )
    return null;
  return key;
}

function validateProductionConfig(config: ServerConfig): void {
  const errors: string[] = [];

  if (!config.adminPassword.trim()) {
    errors.push("ADMIN_PASSWORD must not be empty in production.");
  } else if (isPlaceholderSecret(config.adminPassword)) {
    errors.push(
      "ADMIN_PASSWORD must not be a default or placeholder password in production.",
    );
  }
  if (!config.jwtSecret.trim()) {
    errors.push("JWT_SECRET must not be empty in production.");
  } else if (
    config.jwtSecret === DEFAULT_JWT_SECRET ||
    isPlaceholderSecret(config.jwtSecret)
  ) {
    errors.push(
      "JWT_SECRET must not be a default or placeholder secret in production.",
    );
  } else if (config.jwtSecret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH) {
    errors.push(
      `JWT_SECRET must be at least ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters in production.`,
    );
  }
  if (!config.icecastAdminPassword.trim()) {
    errors.push("ICECAST_ADMIN_PASSWORD must not be empty in production.");
  } else if (isPlaceholderSecret(config.icecastAdminPassword)) {
    errors.push(
      "ICECAST_ADMIN_PASSWORD must not be a default or placeholder password in production.",
    );
  }
  if (!config.icecastSourcePassword.trim()) {
    errors.push("ICECAST_SOURCE_PASSWORD must not be empty in production.");
  } else if (isPlaceholderSecret(config.icecastSourcePassword)) {
    errors.push(
      "ICECAST_SOURCE_PASSWORD must not be a default or placeholder password in production.",
    );
  }

  if (!config.broadcastProxySecret.trim()) {
    errors.push("BROADCAST_PROXY_SECRET must not be empty in production.");
  } else if (isPlaceholderSecret(config.broadcastProxySecret)) {
    errors.push(
      "BROADCAST_PROXY_SECRET must not be a default or placeholder secret in production.",
    );
  } else if (
    config.broadcastProxySecret.length < MIN_PRODUCTION_PROXY_SECRET_LENGTH
  ) {
    errors.push(
      `BROADCAST_PROXY_SECRET must be at least ${MIN_PRODUCTION_PROXY_SECRET_LENGTH} characters in production.`,
    );
  } else if (config.broadcastProxySecret.length > 512) {
    errors.push(
      "BROADCAST_PROXY_SECRET must be at most 512 characters in production.",
    );
  }

  if (!config.credentialsEncryptionKey.trim()) {
    errors.push("CREDENTIALS_ENCRYPTION_KEY must not be empty in production.");
  } else if (!decodeCredentialsEncryptionKey(config.credentialsEncryptionKey)) {
    errors.push(
      "CREDENTIALS_ENCRYPTION_KEY must be canonical base64 encoding exactly 32 bytes.",
    );
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid production configuration:\n- ${errors.join("\n- ")}`,
    );
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = readInteger(
    "SERVER_PORT/PORT",
    env.SERVER_PORT ?? env.PORT,
    4550,
    1,
    65535,
  );
  const dataDir = env.DATA_DIR ?? "./data";
  const credentialsEncryptionKey = env.CREDENTIALS_ENCRYPTION_KEY ?? "";
  if (
    env.NODE_ENV !== "production" &&
    credentialsEncryptionKey &&
    !decodeCredentialsEncryptionKey(credentialsEncryptionKey)
  ) {
    throw new Error(
      "Invalid configuration: CREDENTIALS_ENCRYPTION_KEY must be canonical base64 encoding exactly 32 bytes.",
    );
  }
  const config: ServerConfig = {
    port,
    dataDir,
    dbPath: env.DATABASE_PATH ?? join(dataDir, "ownfm.sqlite"),
    playlistDir: env.PLAYLIST_DIR ?? join(dataDir, "playlists"),
    icecastPublicUrl: (
      env.ICECAST_PUBLIC_URL ?? "http://localhost:8000"
    ).replace(/\/+$/, ""),
    icecastInternalUrl: (
      env.ICECAST_INTERNAL_URL ??
      env.ICECAST_PUBLIC_URL ??
      "http://localhost:8000"
    ).replace(/\/+$/, ""),
    icecastAdminPassword: env.ICECAST_ADMIN_PASSWORD ?? "admin",
    serverInternalUrl: (
      env.SERVER_INTERNAL_URL ?? `http://localhost:${port}`
    ).replace(/\/+$/, ""),
    icecastSourcePassword: env.ICECAST_SOURCE_PASSWORD ?? "hackme",
    broadcastProxySecret: env.BROADCAST_PROXY_SECRET ?? "",
    credentialsEncryptionKey,
    loginRateLimitMaxAttempts: readInteger(
      "LOGIN_RATE_LIMIT_MAX_ATTEMPTS",
      env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
      5,
      1,
      100,
    ),
    loginRateLimitWindowSec: readInteger(
      "LOGIN_RATE_LIMIT_WINDOW_SEC",
      env.LOGIN_RATE_LIMIT_WINDOW_SEC,
      900,
      1,
      86400,
    ),
    trustProxy: readBoolean("TRUST_PROXY", env.TRUST_PROXY, false),
    playlistRefreshMinutes: readInteger(
      "PLAYLIST_REFRESH_MINUTES",
      env.PLAYLIST_REFRESH_MINUTES,
      10,
      1,
    ),
    adminUser: env.ADMIN_USER ?? "admin",
    adminPassword: env.ADMIN_PASSWORD ?? "", // empty => dev/test open mode; rejected in production
    jwtSecret: env.JWT_SECRET ?? DEFAULT_JWT_SECRET,
    jwtTtlSec: readInteger("JWT_TTL_SEC", env.JWT_TTL_SEC, 60 * 60 * 24 * 7, 1),
  };

  if (env.NODE_ENV === "production") validateProductionConfig(config);
  return config;
}

// Validate before the database, broadcast services, or HTTP listener are initialized.
export const config = loadConfig();

export function newId(): string {
  return randomUUID();
}
