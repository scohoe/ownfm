import type { Db } from "../db.js";
import { newId } from "../config.js";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

export interface User {
  id: string;
  username: string;
  role: "admin" | "user";
  createdAt: string;
  updatedAt: string;
}

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  role: string;
  created_at: string;
  updated_at: string;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hash] = parts;
  if (!salt || !hash) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export class UserService {
  constructor(private db: Db) {}

  list(): User[] {
    const rows = this.db
      .prepare(
        "SELECT id,username,role,created_at,updated_at FROM users ORDER BY created_at ASC",
      )
      .all() as unknown as UserRow[];
    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      role: (r.role === "admin" ? "admin" : "user") as User["role"],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  get(id: string): User | null {
    const r = this.db
      .prepare(
        "SELECT id,username,role,created_at,updated_at FROM users WHERE id = ?",
      )
      .get(id) as unknown as UserRow | undefined;
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      role: (r.role === "admin" ? "admin" : "user") as User["role"],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  getWithHash(id: string): (User & { passwordHash: string }) | null {
    const r = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(id) as unknown as UserRow | undefined;
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      role: (r.role === "admin" ? "admin" : "user") as User["role"],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      passwordHash: r.password_hash,
    };
  }

  getByUsername(username: string): (User & { passwordHash: string }) | null {
    const r = this.db
      .prepare("SELECT * FROM users WHERE username = ?")
      .get(username) as unknown as UserRow | undefined;
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      role: (r.role === "admin" ? "admin" : "user") as User["role"],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      passwordHash: r.password_hash,
    };
  }

  create(input: {
    username: string;
    password: string;
    role?: "admin" | "user";
  }): User {
    const now = new Date().toISOString();
    const id = newId();
    this.db
      .prepare(
        "INSERT INTO users (id,username,password_hash,role,created_at,updated_at) VALUES (?,?,?,?,?,?)",
      )
      .run(
        id,
        input.username,
        hashPassword(input.password),
        input.role ?? "user",
        now,
        now,
      );
    return this.get(id)!;
  }

  delete(id: string): boolean {
    const info = this.db.prepare("DELETE FROM users WHERE id = ?").run(id);
    return info.changes > 0;
  }

  setPassword(id: string, password: string): boolean {
    const now = new Date().toISOString();
    const info = this.db
      .prepare("UPDATE users SET password_hash=?, updated_at=? WHERE id=?")
      .run(hashPassword(password), now, id);
    return info.changes > 0;
  }

  setRole(id: string, role: "admin" | "user"): boolean {
    const now = new Date().toISOString();
    const info = this.db
      .prepare("UPDATE users SET role=?, updated_at=? WHERE id=?")
      .run(role, now, id);
    return info.changes > 0;
  }

  authenticate(username: string, password: string): User | null {
    const u = this.getByUsername(username);
    if (!u) return null;
    if (!verifyPassword(password, u.passwordHash)) return null;
    return {
      id: u.id,
      username: u.username,
      role: u.role,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    };
  }

  /** Seed an admin account from env vars if none exist. Returns true if seeded. */
  seedFromEnv(adminUser: string, adminPassword: string): boolean {
    if (!adminPassword) return false;
    if (this.list().length > 0) return false;
    this.create({
      username: adminUser,
      password: adminPassword,
      role: "admin",
    });
    return true;
  }
}
