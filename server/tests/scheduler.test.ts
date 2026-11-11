import { describe, it, expect, beforeEach } from "vitest";
import { openDb } from "../src/db.js";
import { ConnectionService } from "../src/connections/service.js";
import { StationService } from "../src/stations/service.js";
import { Scheduler } from "../src/stations/scheduler.js";
import type { Connection, Connector, Track } from "../src/connectors/types.js";
import { StationRulesSchema } from "../src/stations/schema.js";
import type { Db } from "../src/db.js";

function makeTrack(i: number, artist = `Artist ${i % 3}`): Track {
  return {
    connId: "c1",
    id: `t${i}`,
    key: `c1:t${i}`,
    artist,
    album: "Album",
    title: `Track ${i}`,
    genre: "Rock",
    year: 1975,
    durationSec: 200,
    coverUrl: null,
    playUrl: `http://x/stream?id=t${i}`,
    playCount: 0,
    rating: null,
    weight: 1,
  };
}

describe("Scheduler", () => {
  let db: Db;
  let connections: ConnectionService;
  let stations: StationService;
  let scheduler: Scheduler;
  const tracks = Array.from({ length: 20 }, (_, i) => makeTrack(i));

  beforeEach(() => {
    db = openDb(":memory:");
    connections = new ConnectionService(db);
    stations = new StationService(db);
    const conn: Connection = {
      id: "c1", type: "subsonic", name: "t", baseUrl: "http://x",
      auth: { username: "u", password: "p" }, libraryIds: [], lastSync: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    // insert connection row via service
    connections.create({ type: "subsonic", name: "t", baseUrl: "http://x", auth: { username: "u", password: "p" }, libraryIds: [] });
    const factory = () => ({
      type: "subsonic" as const,
      test: async () => ({ ok: true }),
      getLibraryMeta: async () => ({ genres: [], decades: [], playlists: [] }),
      resolvePool: async () => [...tracks],
      streamUrl: (t: Track) => t.playUrl,
    }) as Connector;
    scheduler = new Scheduler(db, connections, factory);
  });

  it("returns requested number of tracks", async () => {
    const rules = StationRulesSchema.parse({
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [], artistSeparation: 0, noRepeatHours: 0, crossfadeSec: 2,
    });
    const station = stations.create({ name: "S", mode: "personal", description: "", artwork: null, rules, active: true });
    const out = await scheduler.next(station, "listener1", 5);
    expect(out.length).toBe(5);
  });

  it("does not repeat within noRepeat window", async () => {
    const rules = StationRulesSchema.parse({
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [], artistSeparation: 0, noRepeatHours: 100, crossfadeSec: 2,
    });
    const station = stations.create({ name: "S", mode: "personal", description: "", artwork: null, rules, active: true });
    const first = await scheduler.next(station, "l", 5);
    const firstKeys = new Set(first.map((t) => t.key));
    const second = await scheduler.next(station, "l", 5);
    for (const t of second) expect(firstKeys.has(t.key)).toBe(false);
  });

  it("enforces artist separation", async () => {
    const rules = StationRulesSchema.parse({
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [], artistSeparation: 2, noRepeatHours: 0, crossfadeSec: 2,
    });
    const station = stations.create({ name: "S", mode: "personal", description: "", artwork: null, rules, active: true });
    const out = await scheduler.next(station, "l", 6);
    for (let i = 2; i < out.length; i++) {
      // artist of pick i should not equal artists of two previous picks
      expect(out[i].artist).not.toBe(out[i - 1].artist);
      expect(out[i].artist).not.toBe(out[i - 2].artist);
    }
  });

  it("poolInfo warns when pool too small", () => {
    const rules = StationRulesSchema.parse({
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [], artistSeparation: 0, noRepeatHours: 24, crossfadeSec: 2,
    });
    const station = stations.create({ name: "S", mode: "personal", description: "", artwork: null, rules, active: true });
    const info = scheduler.poolInfo(station, tracks);
    expect(info.warning).not.toBeNull();
    expect(info.noRepeatCap).toBeLessThan(24);
  });

  it("weights influence selection (smoke)", async () => {
    const weightedTracks = tracks.map((t, i) => ({ ...t, weight: i < 5 ? 100 : 1 }));
    const factory = () => ({
      type: "subsonic" as const,
      test: async () => ({ ok: true }),
      getLibraryMeta: async () => ({ genres: [], decades: [], playlists: [] }),
      resolvePool: async () => weightedTracks,
      streamUrl: (t: Track) => t.playUrl,
    }) as Connector;
    const s2 = new Scheduler(db, connections, factory);
    const rules = StationRulesSchema.parse({
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [], artistSeparation: 0, noRepeatHours: 0, crossfadeSec: 2,
    });
    const station = stations.create({ name: "W", mode: "personal", description: "", artwork: null, rules, active: true });
    // invalidate cached pool from previous scheduler by using new station id; pool cached per station in first scheduler only
    const out = await s2.next(station, "l", 50);
    const heavy = out.filter((t) => Number(t.id.slice(1)) < 5).length;
    expect(heavy).toBeGreaterThan(25);
  });
});
