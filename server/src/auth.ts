import { SignJWT, jwtVerify } from "jose";
import type { FastifyRequest, FastifyReply } from "fastify";
import { config } from "./config.js";

const secret = new TextEncoder().encode(config.jwtSecret);

export interface AuthContext {
  user: string | null; // null in open/dev mode
  openMode: boolean;
}

export function openMode(): boolean {
  return config.adminPassword === "";
}

export async function issueToken(username: string, role: string = "admin"): Promise<string> {
  return new SignJWT({ sub: username, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${config.jwtTtlSec}s`)
    .sign(secret);
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function authPreHandler(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (openMode()) {
    (req as FastifyRequest & { auth?: AuthContext }).auth = { user: "dev", openMode: true };
    return;
  }
  const header = req.headers.authorization ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  if (!m) {
    reply.code(401).send({ error: "missing bearer token" });
    return;
  }
  const sub = await verifyToken(m[1]);
  if (!sub) {
    reply.code(401).send({ error: "invalid or expired token" });
    return;
  }
  (req as FastifyRequest & { auth?: AuthContext }).auth = { user: sub, openMode: false };
}

export function requireAuth() {
  return authPreHandler;
}
