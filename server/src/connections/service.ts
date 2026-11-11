import type { Db } from "../db.js";
import type { Connection, ConnectionAuth } from "../connectors/types.js";
import { newId } from "../config.js";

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

function rowToConn(r: ConnectionRow): Connection {
  return {
    id: r.id,
    type: r.type as Connection["type"],
    name: r.name,
    baseUrl: r.base_url,
    auth: JSON.parse(r.auth_json) as ConnectionAuth,
    libraryIds: JSON.parse(r.library_ids) as string[],
    lastSync: r.last_sync,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class ConnectionService {
  constructor(private db: Db) {}

  list(): Connection[] {
    const rows = this.db.prepare("SELECT * FROM connections ORDER BY created_at DESC").all() as unknown as ConnectionRow[];
    return rows.map(rowToConn);
  }

  get(id: string): Connection | null {
    const r = this.db.prepare("SELECT * FROM connections WHERE id = ?").get(id) as unknown as ConnectionRow | undefined;
    return r ? rowToConn(r) : null;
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
      .run(id, input.type, input.name, input.baseUrl, JSON.stringify(input.auth), JSON.stringify(input.libraryIds), now, now);
    return this.get(id)!;
  }

  patch(id: string, patch: Partial<{
    type: Connection["type"]; name: string; baseUrl: string; auth: ConnectionAuth; libraryIds: string[];
  }>): Connection | null {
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
      .run(next.type, next.name, next.baseUrl, JSON.stringify(next.auth), JSON.stringify(next.libraryIds), now, id);
    return this.get(id);
  }

  delete(id: string): boolean {
    const info = this.db.prepare("DELETE FROM connections WHERE id = ?").run(id);
    return info.changes > 0;
  }

  touchSync(id: string): void {
    this.db.prepare("UPDATE connections SET last_sync=? WHERE id=?").run(new Date().toISOString(), id);
  }
}
