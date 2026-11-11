import { describe, it, expect, beforeEach } from "vitest";
import { buildApp } from "../src/app.js";
import type { FastifyInstance } from "fastify";
import type { Connection, Connector, Track } from "../src/connectors/types.js";

function makeTrack(i: number): Track {
  return {
    connId: "c1", id: `t${i}`, key: `c1:t${i}`, artist: `A${i % 4}`, album: "Alb",
    title: `T${i}`, genre: "Rock", year: 1975, durationSec: 200, coverUrl: null,
    playUrl: `http://x/stream?id=t${i}`, playCount: 0, rating: null, weight: 1,
  };
}
const TRACKS = Array.from({ length: 12 }, (_, i) => makeTrack(i));

function stubFactory() {
  return (_c: Connection): Connector => ({
    type: "subsonic",
    test: async () => ({ ok: true, serverVersion: "1.0" }),
    getLibraryMeta: async () => ({ genres: [{ name: "Rock", albumCount: 1, songCount: TRACKS.length }], decades: [1970], playlists: [] }),
    resolvePool: async () => [...TRACKS],
    streamUrl: (t: Track) => t.playUrl,
  });
}

describe("OwnFM API (M1)", () => {
  let app: FastifyInstance;
  beforeEach(async () => {
    app = buildApp({ dbPath: ":memory:", connectorFactory: stubFactory() });
    await app.ready();
  });

  it("healthz", async () => {
    const r = await app.inject({ method: "GET", url: "/healthz" });
    expect(r.statusCode).toBe(200);
    expect(r.json().ok).toBe(true);
  });

  it("connection CRUD + test + meta", async () => {
    const create = await app.inject({
      method: "POST", url: "/api/connections",
      payload: { type: "subsonic", name: "nd", baseUrl: "http://localhost:4533", auth: { username: "u", password: "p" } },
    });
    expect(create.statusCode).toBe(201);
    const id = create.json().id;
    const test = await app.inject({ method: "POST", url: `/api/connections/${id}/test` });
    expect(test.json().ok).toBe(true);
    const meta = await app.inject({ method: "GET", url: `/api/connections/${id}/meta` });
    expect(meta.json().genres[0].name).toBe("Rock");
  });

  it("station CRUD + resolve + personal", async () => {
    // connection first
    const c = await app.inject({
      method: "POST", url: "/api/connections",
      payload: { type: "subsonic", name: "nd", baseUrl: "http://localhost:4533", auth: { username: "u", password: "p" } },
    });
    expect(c.statusCode).toBe(201);

    const create = await app.inject({
      method: "POST", url: "/api/stations",
      payload: {
        name: "Rock Radio",
        rules: { include: [{ type: "genre", value: "Rock", weight: 1 }], exclude: [], artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2 },
      },
    });
    expect(create.statusCode).toBe(201);
    const sid = create.json().id;

    const resolve = await app.inject({ method: "POST", url: `/api/stations/${sid}/resolve` });
    expect(resolve.json().poolSize).toBe(12);

    const personal = await app.inject({ method: "GET", url: `/api/stations/${sid}/personal?n=5` });
    expect(personal.statusCode).toBe(200);
    expect(personal.json().tracks.length).toBe(5);

    // patch
    const patch = await app.inject({ method: "PATCH", url: `/api/stations/${sid}`, payload: { name: "Rock Radio 2" } });
    expect(patch.json().name).toBe("Rock Radio 2");

    // delete
    const del = await app.inject({ method: "DELETE", url: `/api/stations/${sid}` });
    expect(del.statusCode).toBe(204);
  });

  it("rejects station with no includes", async () => {
    const r = await app.inject({
      method: "POST", url: "/api/stations",
      payload: { name: "Bad", rules: { include: [], exclude: [], artistSeparation: 0, noRepeatHours: 0, crossfadeSec: 0 } },
    });
    expect(r.statusCode).toBe(400);
  });
});
