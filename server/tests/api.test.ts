import { describe, it, expect, beforeEach } from "vitest";
import { buildApp } from "../src/app.js";
import type { FastifyInstance } from "fastify";
import type { Connection, Connector, Track } from "../src/connectors/types.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  let playlistDir: string;
  beforeEach(async () => {
    playlistDir = mkdtempSync(join(tmpdir(), "ownfm-"));
    app = buildApp({ dbPath: ":memory:", connectorFactory: stubFactory(), playlistDir, cacheTracks: false });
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

  it("never returns stored media credentials from connection APIs", async () => {
    const create = await app.inject({
      method: "POST", url: "/api/connections",
      payload: { type: "subsonic", name: "private", baseUrl: "http://localhost:4533", auth: { username: "u", password: "do-not-return-this" } },
    });
    expect(create.statusCode).toBe(201);
    expect(create.json().auth).toEqual({});
    expect(create.json().authConfigured).toBe(true);
    const id = create.json().id;

    for (const response of [
      await app.inject({ method: "GET", url: "/api/connections" }),
      await app.inject({ method: "GET", url: `/api/connections/${id}` }),
      await app.inject({ method: "PATCH", url: `/api/connections/${id}`, payload: { name: "renamed" } }),
    ]) {
      expect(response.body).not.toContain("do-not-return-this");
      expect(response.body).not.toContain('"password"');
    }

    const tested = await app.inject({ method: "POST", url: `/api/connections/${id}/test` });
    expect(tested.json().ok).toBe(true);
  });

  it("station CRUD + resolve + personal", async () => {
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

    const resolve = await app.inject({ method: "POST", url: `/api/stations/${sid}/resolve`, payload: {} });
    expect(resolve.json().poolSize).toBe(12);

    const personal = await app.inject({ method: "GET", url: `/api/stations/${sid}/personal?n=5` });
    expect(personal.statusCode).toBe(200);
    expect(personal.json().tracks.length).toBe(5);

    const patch = await app.inject({ method: "PATCH", url: `/api/stations/${sid}`, payload: { name: "Rock Radio 2" } });
    expect(patch.json().name).toBe("Rock Radio 2");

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

  it("broadcast station: stream url + refresh writes playlist", async () => {
    const c = await app.inject({
      method: "POST", url: "/api/connections",
      payload: { type: "subsonic", name: "nd", baseUrl: "http://localhost:4533", auth: { username: "u", password: "p" } },
    });
    expect(c.statusCode).toBe(201);

    const create = await app.inject({
      method: "POST", url: "/api/stations",
      payload: {
        name: "Rock FM",
        mode: "broadcast",
        rules: { include: [{ type: "genre", value: "Rock", weight: 1 }], exclude: [], artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2 },
      },
    });
    expect(create.statusCode).toBe(201);
    const sid = create.json().id;

    const stream = await app.inject({ method: "GET", url: `/api/stations/${sid}/stream` });
    expect(stream.statusCode).toBe(200);
    expect(stream.json().url).toContain(".mp3");

    const refresh = await app.inject({ method: "POST", url: `/api/stations/${sid}/broadcast/refresh`, payload: {} });
    expect(refresh.statusCode).toBe(200);
    expect(refresh.json().trackCount).toBe(TRACKS.length);

    rmSync(playlistDir, { recursive: true, force: true });
  });

  it("uses collision-free broadcast slugs in stream, M3U, and REST URLs", async () => {
    const makeStation = async (name: string) => {
      const created = await app.inject({
        method: "POST", url: "/api/stations",
        payload: {
          name, mode: "broadcast",
          rules: { include: [{ type: "all", value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 0 },
        },
      });
      expect(created.statusCode).toBe(201);
      return created.json();
    };
    const first = await makeStation("My Station");
    const second = await makeStation("my-station!");

    const firstStream = await app.inject({ method: "GET", url: `/api/stations/${first.id}/stream` });
    const secondStream = await app.inject({ method: "GET", url: `/api/stations/${second.id}/stream` });
    expect(firstStream.json().slug).toBe("my-station");
    expect(secondStream.json().slug).toMatch(/^my-station-[a-f0-9]{6}$/);

    const firstM3u = await app.inject({ method: "GET", url: `/api/stations/${first.id}/m3u` });
    const secondM3u = await app.inject({ method: "GET", url: `/api/stations/${second.id}/m3u` });
    expect(firstM3u.body).toContain(firstStream.json().url);
    expect(secondM3u.body).toContain(secondStream.json().url);

    const rest = await app.inject({ method: "GET", url: "/rest/getInternetRadioStations" });
    expect(rest.statusCode, rest.body).toBe(200);
    const internetRadio = rest.json()["subsonic-response"].internetRadioStations?.internetRadioStation;
    expect(internetRadio, rest.body).toBeDefined();
    const urls = internetRadio.map((entry: any) => entry.streamUrl);
    expect(urls).toContain(firstStream.json().url);
    expect(urls).toContain(secondStream.json().url);
  });

  it("rest internet radio stations + m3u export", async () => {
    const c = await app.inject({
      method: "POST", url: "/api/connections",
      payload: { type: "subsonic", name: "nd", baseUrl: "http://localhost:4533", auth: { username: "u", password: "p" } },
    });
    const create = await app.inject({
      method: "POST", url: "/api/stations",
      payload: { name: "RFM", mode: "broadcast", rules: { include: [{ type: "all", value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2 } },
    });
    const sid = create.json().id;
    const rest = await app.inject({ method: "GET", url: "/rest/getInternetRadioStations" });
    expect(rest.statusCode).toBe(200);
    const stations = rest.json()["subsonic-response"].internetRadioStations.internetRadioStation;
    expect(stations.length).toBe(1);
    expect(stations[0].streamUrl).toContain(".mp3");
    const m3u = await app.inject({ method: "GET", url: `/api/stations/${sid}/m3u` });
    expect(m3u.statusCode).toBe(200);
    expect(m3u.body).toContain(".mp3");
    rmSync(playlistDir, { recursive: true, force: true });
  });
});
