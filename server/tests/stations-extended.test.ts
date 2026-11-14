import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildApp } from "../src/app.js";
import type { FastifyInstance } from "fastify";
import type { Connection, Connector, Track } from "../src/connectors/types.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function makeTrack(i: number): Track {
  return {
    connId: "c1", id: `t${i}`, key: `c1:t${i}`, artist: `A${i % 4}`, album: "Alb",
    title: `T${i}`, genre: "Rock", year: 1975 + (i % 5), durationSec: 200, coverUrl: null,
    playUrl: `http://x/stream?id=t${i}`, playCount: i, rating: 3 + (i % 3), weight: 1,
    bitrate: 128 + i * 32, format: i % 2 ? "mp3" : "flac", favorite: i % 3 === 0,
    addedAt: new Date(Date.now() - i * 86400000).toISOString(),
  };
}
const TRACKS = Array.from({ length: 12 }, (_, i) => makeTrack(i));

function stubFactory() {
  return (_c: Connection): Connector => ({
    type: "subsonic",
    test: async () => ({ ok: true, serverVersion: "1.0" }),
    getLibraryMeta: async () => ({ genres: [{ name: "Rock", albumCount: 1, songCount: TRACKS.length }], decades: [1970], playlists: [] }),
    resolvePool: async () => [...TRACKS],
    resolveRule: async (rule: any) => [...TRACKS],
    streamUrl: (t: Track) => t.playUrl,
  });
}

describe("Station building (extended rules)", () => {
  let app: FastifyInstance;
  let playlistDir: string;
  beforeEach(async () => {
    playlistDir = mkdtempSync(join(tmpdir(), "ownfm-"));
    app = buildApp({ dbPath: ":memory:", connectorFactory: stubFactory(), playlistDir, cacheTracks: false });
    await app.ready();
    // connection
    await app.inject({ method: "POST", url: "/api/connections", payload: { type: "subsonic", name: "nd", baseUrl: "http://localhost:4533", auth: { username: "u", password: "p" } } });
  });

  it("creates station with new rule types", async () => {
    const create = await app.inject({
      method: "POST", url: "/api/stations",
      payload: {
        name: "Extended",
        rules: {
          include: [
            { type: "yearRange", value: "1975-1979", weight: 1, min: 1975, max: 1979 },
            { type: "rating", value: "4", min: 4, weight: 1 },
            { type: "playCount", value: "2", min: 2, weight: 1 },
            { type: "favorites", value: "*", weight: 1 },
            { type: "recentlyAdded", value: "30", days: 30, weight: 1 },
            { type: "bitrate", value: "256", min: 256, weight: 1 },
            { type: "format", value: "flac", weight: 1 },
            { type: "album", value: "Alb", weight: 1 },
            { type: "track", value: "T1", weight: 1 },
          ],
          exclude: [{ type: "artist", value: "A0", weight: 1 }],
          artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2,
          groupCombine: "or",
        },
      },
    });
    expect(create.statusCode).toBe(201);
  });

  it("supports AND group combine", async () => {
    const create = await app.inject({
      method: "POST", url: "/api/stations",
      payload: {
        name: "AndStation",
        rules: {
          include: [
            { type: "genre", value: "Rock", weight: 1 },
            { type: "year", value: "1975", weight: 1 },
          ],
          exclude: [],
          artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2,
          groupCombine: "and",
          includeMode: "and",
        },
      },
    });
    expect(create.statusCode).toBe(201);
    const sid = create.json().id;
    const resolve = await app.inject({ method: "POST", url: `/api/stations/${sid}/resolve`, payload: {} });
    expect(resolve.json().poolSize).toBe(12);
  });

  it("preview endpoint returns pool info", async () => {
    const conns = await app.inject({ method: "GET", url: "/api/connections" });
    const cid = conns.json()[0].id;
    const r = await app.inject({
      method: "POST", url: "/api/stations/preview",
      payload: { connectionId: cid, rules: { include: [{ type: "all", value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2 } },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().poolSize).toBe(12);
    expect(Array.isArray(r.json().sample)).toBe(true);
  });

  it("presets endpoint lists presets", async () => {
    const r = await app.inject({ method: "GET", url: "/api/stations/presets" });
    expect(r.statusCode).toBe(200);
    expect(Array.isArray(r.json())).toBe(true);
    expect(r.json().length).toBeGreaterThan(0);
  });

  it("creates station from preset", async () => {
    const r = await app.inject({ method: "POST", url: "/api/stations/from-preset", payload: { presetId: "favorites", name: "My Favs" } });
    expect(r.statusCode).toBe(201);
    expect(r.json().name).toBe("My Favs");
  });

  it("rejects empty include", async () => {
    const r = await app.inject({
      method: "POST", url: "/api/stations",
      payload: { name: "Bad", rules: { include: [], exclude: [], artistSeparation: 0, noRepeatHours: 0, crossfadeSec: 0 } },
    });
    expect(r.statusCode).toBe(400);
  });

  afterEach(() => {
    try { rmSync(playlistDir, { recursive: true, force: true }); } catch {}
  });
});