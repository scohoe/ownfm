import { randomUUID } from "node:crypto";

export const config = {
  port: Number(process.env.SERVER_PORT ?? process.env.PORT ?? 4550),
  dataDir: process.env.DATA_DIR ?? "./data",
  dbPath: process.env.DATABASE_PATH ?? "./data/ownfm.sqlite",
  adminUser: process.env.ADMIN_USER ?? "admin",
  adminPassword: process.env.ADMIN_PASSWORD ?? "", // empty => dev/open mode
  jwtSecret: process.env.JWT_SECRET ?? "ownfm-dev-secret-change-me",
  jwtTtlSec: Number(process.env.JWT_TTL_SEC ?? 60 * 60 * 24 * 7),
};

export function newId(): string {
  return randomUUID();
}
