import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createPlexConnector } from "../src/connectors/plex.js";
import type { Connection } from "../src/connectors/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const F = JSON.parse(readFileSync(join(__dirname, "fixtures", "plex.json"), "utf8"));

function makeConn(overrides: Partial<Connection> = {}): Connection {
  return {
    id: "pconn", type: "plex", name: "px", baseUrl: "http://plex.test:32400",
    auth: { plexToken: "tok" }, libraryIds: [], lastSync: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...overrides,
  };
}

let originalFetch: typeof fetch;
beforeEach(() => {
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const path = url.pathname;
    let body: any = null;
    if (path === "/library/sections") body = F.sections;
    else if (path.endsWith("/genre")) body = F.genres;
    else if (path.includes("/playlists/") && path.endsWith("/items")) body = F.playlistItems;
    else if (path === "/playlists") body = F.playlists;
    else if (path.includes("/all")) {
      const genre = url.searchParams.get("genre");
      body = genre === "Rock" ? F.tracksRock : F.tracksAll;
    } else body = { MediaContainer: { Metadata: [] } };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as any;
});
afterEach(() => { globalThis.fetch = originalFetch; });

describe("PlexConnector", () => {
  it("test() ok", async () => {
    const c = createPlexConnector(makeConn());
    const r = await c.test();
    expect(r.ok).toBe(true);
  });
  it("getLibraryMeta", async () => {
    const c = createPlexConnector(makeConn());
    const m = await c.getLibraryMeta();
    expect(m.genres.map((g) => g.name)).toEqual(["Rock", "Jazz"]);
    expect(m.decades).toContain(1970);
    expect(m.playlists.map((p) => p.name)).toEqual(["My Mix"]);
  });
  it("resolvePool by genre", async () => {
    const c = createPlexConnector(makeConn());
    const rules = { include: [{ type: "genre" as const, value: "Rock", weight: 2 }], exclude: [], artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(2);
    expect(tracks[0].playUrl).toContain("/library/parts/");
    expect(tracks[0].weight).toBe(2);
  });
  it("resolvePool all", async () => {
    const c = createPlexConnector(makeConn());
    const rules = { include: [{ type: "all" as const, value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(2);
  });
});
