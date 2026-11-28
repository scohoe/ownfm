import type { Db } from "../db.js";
import type { Connection, ConnectionAuth } from "../connectors/types.js";
import { config, newId } from "../config.js";
import {
  decryptAuthJson,
  encryptAuthJson,
  isEncryptedAuthJson,
} from "./credentialCrypto.js";

interface ConnectionRow {
  id: string;
  type: string;
  name: string;
  base_url: string;
  auth_json: string;
  library_ids: string;
  last_sync: string | null;
  created_at: string;
  updated_at: string;
}

function decodeAuthJson(
  value: string,
  connectionId: string,
  credentialsEncryptionKey: string,
): ConnectionAuth {
  const json = isEncryptedAuthJson(value)
    ? decryptAuthJson(value, connectionId, credentialsEncryptionKey)
    : value;
  try {
    return JSON.parse(json) as ConnectionAuth;
  } catch {
    throw new Error(
      `Invalid stored credentials for connection ${connectionId}.`,
    );
  }
}

function rowToConn(
  r: ConnectionRow,
  credentialsEncryptionKey: string,
): Connection {
  return {
    id: r.id,
    type: r.type as Connection["type"],
    name: r.name,
    baseUrl: r.base_url,
    auth: decodeAuthJson(r.auth_json, r.id, credentialsEncryptionKey),
    libraryIds: JSON.parse(r.library_ids) as string[],
    lastSync: r.last_sync,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class ConnectionService {
  constructor(
    private db: Db,
    private credentialsEncryptionKey: string = config.credentialsEncryptionKey,
  ) {
    if (!credentialsEncryptionKey && process.env.NODE_ENV === "production") {
      throw new Error("CREDENTIALS_ENCRYPTION_KEY is required in production.");
    }
    this.migrateLegacyCredentials();
  }

  private migrateLegacyCredentials(): void {
    if (!this.credentialsEncryptionKey) return;

    const rows = this.db
      .prepare("SELECT id, auth_json FROM connections")
      .all() as unknown as ConnectionRow[];
    // Fail at startup rather than serving a healthy app with an unusable key.
    for (const row of rows) {
      if (isEncryptedAuthJson(row.auth_json)) {
        decodeAuthJson(row.auth_json, row.id, this.credentialsEncryptionKey);
      }
    }
    if (!rows.some((row) => !isEncryptedAuthJson(row.auth_json))) return;

    this.db.exec("BEGIN IMMEDIATE");
    try {
      const currentRows = this.db
        .prepare("SELECT id, auth_json FROM connections")
        .all() as unknown as ConnectionRow[];
      const update = this.db.prepare(
        "UPDATE connections SET auth_json=? WHERE id=?",
      );
      for (const row of currentRows) {
        if (isEncryptedAuthJson(row.auth_json)) continue;
        update.run(
          encryptAuthJson(row.auth_json, row.id, this.credentialsEncryptionKey),
          row.id,
        );
      }
      this.db.exec("COMMIT");
      // Purge old plaintext pages/WAL frames left by the migration.
      this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      this.db.exec("VACUUM");
    } catch (error) {
      try {
        this.db.exec("ROLLBACK");
      } catch {}
      throw error;
    }
  }

  private serializeAuth(auth: ConnectionAuth, connectionId: string): string {
    const json = JSON.stringify(auth);
    return this.credentialsEncryptionKey
      ? encryptAuthJson(json, connectionId, this.credentialsEncryptionKey)
      : json;
  }

  list(): Connection[] {
    const rows = this.db
      .prepare("SELECT * FROM connections ORDER BY created_at DESC")
      .all() as unknown as ConnectionRow[];
    return rows.map((row) => rowToConn(row, this.credentialsEncryptionKey));
  }

  get(id: string): Connection | null {
    const r = this.db
      .prepare("SELECT * FROM connections WHERE id = ?")
      .get(id) as unknown as ConnectionRow | undefined;
    return r ? rowToConn(r, this.credentialsEncryptionKey) : null;
  }

  create(input: {
    type: Connection["type"];
    name: string;
    baseUrl: string;
    auth: ConnectionAuth;
    libraryIds: string[];
  }): Connection {
    const now = new Date().toISOString();
    const id = newId();
    this.db
      .prepare(
        `INSERT INTO connections (id,type,name,base_url,auth_json,library_ids,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?)`,
      )
      .run(
        id,
        input.type,
        input.name,
        input.baseUrl,
        this.serializeAuth(input.auth, id),
        JSON.stringify(input.libraryIds),
        now,
        now,
      );
    return this.get(id)!;
  }

  patch(
    id: string,
    patch: Partial<{
      type: Connection["type"];
      name: string;
      baseUrl: string;
      auth: ConnectionAuth;
      libraryIds: string[];
    }>,
  ): Connection | null {
    const cur = this.get(id);
    if (!cur) return null;
    const now = new Date().toISOString();
    const next = {
      type: patch.type ?? cur.type,
      name: patch.name ?? cur.name,
      baseUrl: patch.baseUrl ?? cur.baseUrl,
      auth: patch.auth ?? cur.auth,
      libraryIds: patch.libraryIds ?? cur.libraryIds,
    };
    this.db
      .prepare(
        `UPDATE connections SET type=?,name=?,base_url=?,auth_json=?,library_ids=?,updated_at=? WHERE id=?`,
      )
      .run(
        next.type,
        next.name,
        next.baseUrl,
        this.serializeAuth(next.auth, id),
        JSON.stringify(next.libraryIds),
        now,
        id,
      );
    return this.get(id);
  }

  delete(id: string): boolean {
    const info = this.db
      .prepare("DELETE FROM connections WHERE id = ?")
      .run(id);
    return info.changes > 0;
  }

  touchSync(id: string): void {
    this.db
      .prepare("UPDATE connections SET last_sync=? WHERE id=?")
      .run(new Date().toISOString(), id);
  }
}
