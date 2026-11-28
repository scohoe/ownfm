import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "./config.js";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as {
  DatabaseSync: new (path: string) => any;
};

export interface Db {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...args: any[]): any[];
    get(...args: any[]): any;
    run(...args: any[]): { changes: number; lastInsertRowid: number | bigint };
  };
  close(): void;
}

export function openDb(path: string = config.dbPath): Db {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path) as Db;
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA secure_delete = ON");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      auth_json TEXT NOT NULL,
      library_ids TEXT NOT NULL DEFAULT '[]',
      last_sync TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'both',
      description TEXT NOT NULL DEFAULT '',
      artwork TEXT,
      rules_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_for_user TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS play_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      station_id TEXT NOT NULL,
      listener_id TEXT NOT NULL,
      track_key TEXT NOT NULL,
      played_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_play_history_station_listener
      ON play_history (station_id, listener_id, played_at);

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}
