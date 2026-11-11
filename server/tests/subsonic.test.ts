import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createSubsonicConnector } from "../src/connectors/subsonic.js";
import type { Connection } from "../src/connectors/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "fixtures", "subsonic.json"), "utf8"));

function makeConn(overrides: Partial<Connection> = {}): Connection {
  return {
    id: "c1",
    type: "subsonic",
    name: "test",
    baseUrl: "http://example.test",
    auth: { username: "u", password: "p" },
    libraryIds: [],
    lastSync: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

let originalFetch: typeof fetch;
beforeEach(() => {
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const endpoint = url.pathname.split("/").pop()!;
    const params = url.searchParams;
    let body: any = null;
    if (endpoint === "ping") body = fixture.ping;
    else if (endpoint === "getGenres") body = fixture.getGenres;
    else if (endpoint === "getSongsByGenre") body = fixture[`getSongsByGenre_${params.get("genre")}`] ?? fixture.getSongsByGenre_Rock;
    else if (endpoint === "getAlbumList2") body = fixture.getAlbumList2;
    else if (endpoint === "getAlbum") body = { "subsonic-response": { status: "ok", album: { song: [] } } };
    else if (endpoint === "getPlaylist") body = fixture.getPlaylist;
    else if (endpoint === "getPlaylists") body = fixture.getPlaylists;
    else if (endpoint === "search3") body = fixture.search3;
    else if (endpoint === "getRandomSongs") body = fixture.getRandomSongs;
    else body = { "subsonic-response": { status: "ok" } };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as any;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("SubsonicConnector", () => {
  it("test() reports ok with server version", async () => {
    const c = createSubsonicConnector(makeConn());
    const r = await c.test();
    expect(r.ok).toBe(true);
    expect(r.serverVersion).toBe("1.16.1");
  });

  it("getLibraryMeta returns genres, decades, playlists", async () => {
    const c = createSubsonicConnector(makeConn());
    const meta = await c.getLibraryMeta();
    expect(meta.genres.map((g) => g.name)).toEqual(["Rock", "Jazz"]);
    expect(meta.playlists.map((p) => p.name)).toEqual(["My Mix"]);
    expect(meta.decades).toContain(1970);
  });

  it("resolvePool by genre returns tracks with playUrls", async () => {
    const c = createSubsonicConnector(makeConn());
    const rules = { include: [{ type: "genre" as const, value: "Rock", weight: 2 }], exclude: [], artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(3);
    expect(tracks[0].artist).toBe("Band A");
    expect(tracks[0].playUrl).toContain("/rest/stream");
    expect(tracks[0].weight).toBe(2);
  });

  it("resolvePool applies excludes", async () => {
    const c = createSubsonicConnector(makeConn());
    const rules = {
      include: [{ type: "genre" as const, value: "Rock", weight: 1 }],
      exclude: [{ type: "artist" as const, value: "Band A", weight: 1 }],
      artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2,
    };
    const tracks = await c.resolvePool(rules);
    // fixture search3 returns only t1 for "Band A", so t1 excluded; t2, t3 remain
    expect(tracks.map((t) => t.id).sort()).toEqual(["t2", "t3"]);
  });

  it("resolvePool all returns random songs", async () => {
    const c = createSubsonicConnector(makeConn());
    const rules = { include: [{ type: "all" as const, value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(1);
  });
});
