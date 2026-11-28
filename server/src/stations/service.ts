import type { Db } from "../db.js";
import type { Station, StationRules } from "../connectors/types.js";
import { newId } from "../config.js";
import { parseRules as parseStationRules } from "./schema.js";

interface StationRow {
  id: string;
  name: string;
  mode: string;
  description: string;
  artwork: string | null;
  rules_json: string;
  active: number;
  created_for_user: string | null;
  created_at: string;
  updated_at: string;
}

function rowToStation(r: StationRow): Station {
  return {
    id: r.id,
    name: r.name,
    mode: r.mode as Station["mode"],
    description: r.description,
    artwork: r.artwork,
    rules: parseStationRules(JSON.parse(r.rules_json)),
    active: r.active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class StationService {
  constructor(private db: Db) {}

  list(): Station[] {
    const rows = this.db
      .prepare("SELECT * FROM stations ORDER BY created_at DESC")
      .all() as unknown as StationRow[];
    return rows.map(rowToStation);
  }

  get(id: string): Station | null {
    const r = this.db
      .prepare("SELECT * FROM stations WHERE id = ?")
      .get(id) as unknown as StationRow | undefined;
    return r ? rowToStation(r) : null;
  }

  create(input: {
    name: string;
    mode: Station["mode"];
    description: string;
    artwork: string | null;
    rules: StationRules;
    active: boolean;
  }): Station {
    const now = new Date().toISOString();
    const id = newId();
    this.db
      .prepare(
        `INSERT INTO stations (id,name,mode,description,artwork,rules_json,active,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        id,
        input.name,
        input.mode,
        input.description,
        input.artwork,
        JSON.stringify(input.rules),
        input.active ? 1 : 0,
        now,
        now,
      );
    return this.get(id)!;
  }

  patch(
    id: string,
    patch: Partial<{
      name: string;
      mode: Station["mode"];
      description: string;
      artwork: string | null;
      rules: StationRules;
      active: boolean;
    }>,
  ): Station | null {
    const cur = this.get(id);
    if (!cur) return null;
    const now = new Date().toISOString();
    const next = {
      name: patch.name ?? cur.name,
      mode: patch.mode ?? cur.mode,
      description: patch.description ?? cur.description,
      artwork: patch.artwork === undefined ? cur.artwork : patch.artwork,
      rules: patch.rules ?? cur.rules,
      active: patch.active === undefined ? cur.active : patch.active,
    };
    this.db
      .prepare(
        `UPDATE stations SET name=?,mode=?,description=?,artwork=?,rules_json=?,active=?,updated_at=? WHERE id=?`,
      )
      .run(
        next.name,
        next.mode,
        next.description,
        next.artwork,
        JSON.stringify(next.rules),
        next.active ? 1 : 0,
        now,
        id,
      );
    return this.get(id);
  }

  delete(id: string): boolean {
    const info = this.db.prepare("DELETE FROM stations WHERE id = ?").run(id);
    return info.changes > 0;
  }
}
