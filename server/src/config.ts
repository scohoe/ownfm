import { randomUUID } from "node:crypto";

export const config = {
  port: Number(process.env.SERVER_PORT ?? process.env.PORT ?? 4550),
  dataDir: process.env.DATA_DIR ?? "./data",
  dbPath: process.env.DATABASE_PATH ?? "./data/ownfm.sqlite",
  playlistDir: process.env.PLAYLIST_DIR ?? "./data/playlists",
  icecastPublicUrl: (process.env.ICECAST_PUBLIC_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  icecastInternalUrl: (process.env.ICECAST_INTERNAL_URL ?? process.env.ICECAST_PUBLIC_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  icecastAdminPassword: process.env.ICECAST_ADMIN_PASSWORD ?? "admin",
  serverInternalUrl: (process.env.SERVER_INTERNAL_URL ?? `http://localhost:${Number(process.env.SERVER_PORT ?? process.env.PORT ?? 4550)}`).replace(/\/+$/, ""),
  icecastSourcePassword: process.env.ICECAST_SOURCE_PASSWORD ?? "hackme",
  playlistRefreshMinutes: Number(process.env.PLAYLIST_REFRESH_MINUTES ?? 10),
  adminUser: process.env.ADMIN_USER ?? "admin",
  adminPassword: process.env.ADMIN_PASSWORD ?? "", // empty => dev/open mode
  jwtSecret: process.env.JWT_SECRET ?? "ownfm-dev-secret-change-me",
  jwtTtlSec: Number(process.env.JWT_TTL_SEC ?? 60 * 60 * 24 * 7),
};

export function newId(): string {
  return randomUUID();
}
