import type { Db } from "../db.js";
import type { Connector } from "../connectors/types.js";
import type { Station, StationRules } from "../connectors/types.js";
import type { Track } from "../connectors/types.js";
import { createConnector } from "../connectors/index.js";
import type { Connection } from "../connectors/types.js";
import { ConnectionService } from "../connections/service.js";

interface SessionState {
  recentKeys: string[]; // most recent first, bounded
  recentArtists: string[]; // most recent first, bounded by artistSeparation
  loaded: boolean;
}

export interface PoolInfo {
  poolSize: number;
  noRepeatCap: number; // max noRepeatHours the pool can actually support
  tracksPerHour: number;
  warning: string | null;
}

export class Scheduler {
  private pools = new Map<string, { tracks: Track[]; expires: number }>();
  private sessions = new Map<string, SessionState>();

  constructor(
    private db: Db,
    private connections: ConnectionService,
    private connectorFactory: (c: Connection) => Connector = createConnector,
  ) {}

  private sessionKey(stationId: string, listenerId: string): string {
    return `${stationId}::${listenerId}`;
  }

  private loadRecent(
    stationId: string,
    listenerId: string,
    hours: number,
  ): string[] {
    const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
    const rows = this.db
      .prepare(
        `SELECT track_key FROM play_history
         WHERE station_id = ? AND listener_id = ? AND played_at >= ?`,
      )
      .all(stationId, listenerId, since) as unknown as { track_key: string }[];
    return rows.map((r) => r.track_key);
  }

  private async buildPool(station: Station): Promise<Track[]> {
    return this.buildPoolForRules(station.rules);
  }

  private async buildPoolForRules(
    rules: StationRules,
    connectionIds?: string[],
  ): Promise<Track[]> {
    const allConns = this.connections.list();
    const conns = connectionIds?.length
      ? allConns.filter((c) => connectionIds.includes(c.id))
      : allConns;
    const all: Track[] = [];
    for (const c of conns) {
      let connector: Connector;
      try {
        connector = this.connectorFactory(c);
      } catch {
        continue;
      }
      try {
        const tracks = await connector.resolvePool(rules);
        all.push(...tracks);
      } catch (e) {
        console.warn(
          `[scheduler] connector ${c.id} resolvePool failed:`,
          (e as Error).message,
        );
      }
    }
    // dedupe by key
    const seen = new Set<string>();
    const deduped: Track[] = [];
    for (const t of all) {
      if (seen.has(t.key)) continue;
      seen.add(t.key);
      deduped.push(t);
    }
    return deduped;
  }

  async getPool(station: Station, force = false): Promise<Track[]> {
    const cached = this.pools.get(station.id);
    const now = Date.now();
    if (!force && cached && cached.expires > now) return cached.tracks;
    const tracks = await this.buildPool(station);
    this.pools.set(station.id, { tracks, expires: now + 5 * 60 * 1000 });
    return tracks;
  }

  async resolveRules(
    rules: StationRules,
    connectionIds?: string[],
  ): Promise<Track[]> {
    return this.buildPoolForRules(rules, connectionIds);
  }

  previewInfo(rules: StationRules, pool: Track[]): PoolInfo {
    const fakeStation = { rules } as Station;
    return this.poolInfo(fakeStation, pool);
  }

  invalidatePool(stationId: string): void {
    this.pools.delete(stationId);
  }

  poolInfo(station: Station, pool: Track[]): PoolInfo {
    const avgMin = pool.length
      ? pool.reduce((s, t) => s + (t.durationSec || 240), 0) / pool.length / 60
      : 4;
    const tracksPerHour = 60 / Math.max(avgMin, 1);
    const needed = Math.ceil(station.rules.noRepeatHours * tracksPerHour);
    let warning: string | null = null;
    let cap = station.rules.noRepeatHours;
    if (pool.length === 0) {
      warning = "Pool is empty — broaden the station rules.";
      cap = 0;
    } else if (needed > pool.length) {
      cap = Math.max(0, Math.floor(pool.length / tracksPerHour));
      warning = `Pool (${pool.length} tracks) is too small for a ${station.rules.noRepeatHours}h no-repeat window; auto-capped to ${cap}h.`;
    }
    return { poolSize: pool.length, noRepeatCap: cap, tracksPerHour, warning };
  }

  private getSession(
    stationId: string,
    listenerId: string,
    hours: number,
  ): SessionState {
    const key = this.sessionKey(stationId, listenerId);
    let s = this.sessions.get(key);
    if (!s) {
      s = {
        recentKeys: this.loadRecent(stationId, listenerId, hours),
        recentArtists: [],
        loaded: true,
      };
      this.sessions.set(key, s);
    }
    return s;
  }

  private weightedPick(candidates: Track[]): Track {
    const weights = candidates.map((t) => Math.max(0.1, t.weight ?? 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  async next(station: Station, listenerId: string, n = 1): Promise<Track[]> {
    const pool = await this.getPool(station);
    const info = this.poolInfo(station, pool);
    const effectiveNoRepeat = info.noRepeatCap;
    const sep = station.rules.artistSeparation;
    const session = this.getSession(station.id, listenerId, effectiveNoRepeat);

    const result: Track[] = [];
    for (let i = 0; i < n; i++) {
      const recentSet = new Set(session.recentKeys);
      const recentArtists = new Set(session.recentArtists.slice(0, sep));
      let eligible = pool.filter(
        (t) => !recentSet.has(t.key) && !recentArtists.has(t.artist),
      );
      // relax artist separation if needed
      if (eligible.length === 0) {
        eligible = pool.filter((t) => !recentSet.has(t.key));
      }
      // relax no-repeat if needed
      if (eligible.length === 0) {
        session.recentKeys = [];
        session.recentArtists = [];
        eligible = [...pool];
      }
      if (eligible.length === 0) break;

      const pick = this.weightedPick(eligible);
      result.push(pick);

      session.recentKeys.unshift(pick.key);
      session.recentArtists.unshift(pick.artist);
      // bound recentKeys to effective window size estimate
      const maxRecent = Math.max(
        1,
        Math.ceil(effectiveNoRepeat * info.tracksPerHour),
      );
      if (session.recentKeys.length > maxRecent)
        session.recentKeys.length = maxRecent;
      if (session.recentArtists.length > Math.max(sep, 1) * 4)
        session.recentArtists.length = Math.max(sep, 1) * 4;

      // persist
      try {
        this.db
          .prepare(
            "INSERT INTO play_history (station_id,listener_id,track_key,played_at) VALUES (?,?,?,?)",
          )
          .run(station.id, listenerId, pick.key, new Date().toISOString());
      } catch {
        // ignore
      }
    }
    return result;
  }
}
