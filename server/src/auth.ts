import { SignJWT, jwtVerify } from "jose";
import type { FastifyRequest, FastifyReply } from "fastify";
import { config } from "./config.js";

const secret = new TextEncoder().encode(config.jwtSecret);

export type AuthRole = "admin" | "user";

export interface AuthContext {
  user: string; // "dev" in open mode
  role: AuthRole | null; // null in open mode
  openMode: boolean;
}

export interface VerifiedToken {
  username: string;
  role: AuthRole;
}

type AuthRequest = FastifyRequest & { auth?: AuthContext };

export function openMode(): boolean {
  return config.adminPassword === "";
}

export async function issueToken(
  username: string,
  role: AuthRole = "admin",
): Promise<string> {
  return new SignJWT({ sub: username, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${config.jwtTtlSec}s`)
    .sign(secret);
}

export async function verifyToken(
  token: string,
): Promise<VerifiedToken | null> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || payload.sub.length === 0)
      return null;
    if (payload.role !== "admin" && payload.role !== "user") return null;
    return { username: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

export async function authPreHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (openMode()) {
    (req as AuthRequest).auth = { user: "dev", role: null, openMode: true };
    return;
  }
  const header = req.headers.authorization ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  if (!m) {
    reply.code(401).send({ error: "missing bearer token" });
    return;
  }
  const token = await verifyToken(m[1]);
  if (!token) {
    reply.code(401).send({ error: "invalid or expired token" });
    return;
  }
  (req as AuthRequest).auth = {
    user: token.username,
    role: token.role,
    openMode: false,
  };
}

export function requireAuth() {
  return authPreHandler;
}

export function requireAdmin() {
  return async function adminPreHandler(
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    await authPreHandler(req, reply);
    const auth = (req as AuthRequest).auth;
    if (!auth) return; // authPreHandler already sent a 401 response
    if (auth.openMode || auth.role === "admin") return;
    reply.code(403).send({ error: "admin access required" });
  };
}
