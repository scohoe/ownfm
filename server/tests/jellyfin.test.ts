import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createJellyfinConnector } from "../src/connectors/jellyfin.js";
import type { Connection } from "../src/connectors/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const F = JSON.parse(readFileSync(join(__dirname, "fixtures", "jellyfin.json"), "utf8"));

function makeConn(overrides: Partial<Connection> = {}): Connection {
  return {
    id: "jconn", type: "jellyfin", name: "jf", baseUrl: "http://example.test",
    auth: { username: "admin", password: "secret" }, libraryIds: [], lastSync: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...overrides,
  };
}

let originalFetch: typeof fetch;
beforeEach(() => {
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const path = url.pathname;
    const method = (init?.method ?? "GET").toUpperCase();
    let body: any = null;
    if (path === "/System/Info") body = F.systemInfo;
    else if (path === "/Users/AuthenticateByName") body = F.auth;
    else if (path === "/Users/Me") body = F.me;
    else if (path.startsWith("/Genres")) body = F.genres;
    else if (path.startsWith("/Playlists/") && path.endsWith("/Items")) body = F.playlistItems;
    else if (path.startsWith("/Items") && url.searchParams.get("Genres") === "Rock") body = F.itemsRock;
    else if (path.startsWith("/Items") && url.searchParams.get("IncludeItemTypes") === "Playlist") body = F.playlists;
    else if (path.startsWith("/Items")) body = F.itemsAll;
    else body = { Items: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as any;
});
afterEach(() => { globalThis.fetch = originalFetch; });

describe("JellyfinConnector", () => {
  it("test() ok", async () => {
    const c = createJellyfinConnector(makeConn());
    const r = await c.test();
    expect(r.ok).toBe(true);
    expect(r.serverVersion).toBe("10.9.0");
  });
  it("getLibraryMeta", async () => {
    const c = createJellyfinConnector(makeConn());
    const m = await c.getLibraryMeta();
    expect(m.genres.map((g) => g.name)).toEqual(["Rock", "Jazz"]);
    expect(m.decades).toContain(1970);
    expect(m.playlists.map((p) => p.name)).toEqual(["My Mix"]);
  });
  it("resolvePool by genre", async () => {
    const c = createJellyfinConnector(makeConn());
    const rules = { include: [{ type: "genre" as const, value: "Rock", weight: 2 }], exclude: [], artistSeparation: 2, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(2);
    expect(tracks[0].playUrl).toContain("/Audio/");
    expect(tracks[0].weight).toBe(2);
  });
  it("resolvePool all", async () => {
    const c = createJellyfinConnector(makeConn());
    const rules = { include: [{ type: "all" as const, value: "*", weight: 1 }], exclude: [], artistSeparation: 1, noRepeatHours: 1, crossfadeSec: 2 };
    const tracks = await c.resolvePool(rules);
    expect(tracks.length).toBe(2);
  });
});
