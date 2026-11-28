import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BroadcastService,
  assignBroadcastSlugs,
} from "../src/broadcast/service.js";
import type { Station, StationRules, Track } from "../src/connectors/types.js";
import { openDb, type Db } from "../src/db.js";
import { StationService } from "../src/stations/service.js";
import type { Scheduler } from "../src/stations/scheduler.js";
import { config } from "../src/config.js";

const originalProxySecret = config.broadcastProxySecret;

const rules: StationRules = {
  include: [{ type: "all", value: "*", weight: 1 }],
  exclude: [],
  artistSeparation: 0,
  noRepeatHours: 0,
  crossfadeSec: 0,
};

function track(id: string): Track {
  return {
    connId: "c1",
    id,
    key: `c1:${id}`,
    artist: "Artist",
    album: "Album",
    title: `Track ${id}`,
    genre: "",
    year: null,
    durationSec: 180,
    coverUrl: null,
    playUrl: `https://media.example/${id}`,
    playCount: 0,
    rating: null,
    weight: 1,
  };
}

function slugStation(id: string, name: string, createdAt: string): Station {
  return {
    id,
    name,
    createdAt,
    updatedAt: createdAt,
    mode: "broadcast",
    active: true,
    description: "",
    artwork: null,
    rules,
  };
}

describe("assignBroadcastSlugs", () => {
  it("keeps existing slugs for unique names", () => {
    const slugs = assignBroadcastSlugs([
      slugStation("rock-id", "Rock Radio", "2026-01-01T00:00:00.000Z"),
      slugStation("jazz-id", "Jazz", "2026-01-02T00:00:00.000Z"),
    ]);

    expect(slugs.get("rock-id")).toBe("rock-radio");
    expect(slugs.get("jazz-id")).toBe("jazz");
  });

  it("adds deterministic id suffixes only to normalized-name collisions", () => {
    const oldest = slugStation(
      "abcdef-1111",
      "My Station",
      "2026-01-01T00:00:00.000Z",
    );
    const newer = slugStation(
      "123456-2222",
      "my-station!",
      "2026-01-02T00:00:00.000Z",
    );
    const unique = slugStation(
      "unique-id",
      "Other Station",
      "2026-01-03T00:00:00.000Z",
    );

    const slugs = assignBroadcastSlugs([newer, unique, oldest]);
    const reordered = assignBroadcastSlugs([oldest, newer, unique]);

    expect(slugs.get(oldest.id)).toBe("my-station");
    expect(slugs.get(newer.id)).toBe("my-station-123456");
    expect(slugs.get(unique.id)).toBe("other-station");
    expect(reordered).toEqual(slugs);
  });

  it("ignores inactive and personal stations when allocating slugs", () => {
    const active = slugStation(
      "active-id",
      "Shared Name",
      "2026-01-02T00:00:00.000Z",
    );
    const inactive = {
      ...slugStation("inactive-id", "Shared Name!", "2026-01-01T00:00:00.000Z"),
      active: false,
    };
    const personal = {
      ...slugStation("personal-id", "Shared Name?", "2026-01-01T00:00:00.000Z"),
      mode: "personal" as const,
    };

    expect(assignBroadcastSlugs([inactive, personal, active])).toEqual(
      new Map([[active.id, "shared-name"]]),
    );
  });

  it("does not let a suffix take another station's natural slug", () => {
    const oldest = slugStation("owner-id", "Foo", "2026-01-01T00:00:00.000Z");
    const collision = slugStation(
      "abcdef-2222",
      "Foo!",
      "2026-01-02T00:00:00.000Z",
    );
    const natural = slugStation(
      "natural-id",
      "Foo abcdef",
      "2026-01-03T00:00:00.000Z",
    );

    const slugs = assignBroadcastSlugs([oldest, collision, natural]);

    expect(slugs.get(natural.id)).toBe("foo-abcdef");
    expect(slugs.get(collision.id)).toBe("foo-abcdef-2");
    expect(new Set(slugs.values()).size).toBe(3);
  });
});

describe("BroadcastService reliability", () => {
  let dir: string;
  let db: Db;
  let stations: StationService;
  let scheduler: Scheduler;
  let service: BroadcastService;
  let pool: Track[];
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ownfm-broadcast-"));
    db = openDb(":memory:");
    stations = new StationService(db);
    pool = [];
    scheduler = { getPool: vi.fn(async () => pool) } as unknown as Scheduler;
    service = new BroadcastService(
      stations,
      scheduler,
      dir,
      "http://radio.example",
      true,
    );
    fetchMock = vi.fn().mockRejectedValue(new Error("unexpected fetch"));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    config.broadcastProxySecret = originalProxySecret;
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  function createStation(
    name: string,
    active = true,
    mode: Station["mode"] = "broadcast",
  ): Station {
    return stations.create({
      name,
      active,
      mode,
      description: "",
      artwork: null,
      rules,
    });
  }

  function cacheDir(slug: string): string {
    return join(dir, "cache", slug);
  }

  it("generates valid default Liquidsoap syntax with the environment password", () => {
    service.regenerateEngineConfig();

    const liq = readFileSync(join(dir, "radio.liq"), "utf8");
    expect(liq).toContain("radio = blank()");
    expect(liq).toContain(
      `output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password=environment.get('ICECAST_SOURCE_PASSWORD'), mount="station.mp3", name="OwnFM", radio)`,
    );
    expect(liq).not.toContain('password="hackme"');
  });

  it("generates matching playlist, safe source, and mount lines for a station", () => {
    createStation("Rock Radio");
    service.regenerateEngineConfig();

    const liq = readFileSync(join(dir, "radio.liq"), "utf8");
    expect(liq).toContain(
      'music_rock_radio = playlist(mode="normal", reload=0, reload_mode="watch", "/playlists/rock-radio.m3u")',
    );
    expect(liq).toContain("radio_rock_radio = mksafe(music_rock_radio)");
    expect(liq).toContain(
      `output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password=environment.get('ICECAST_SOURCE_PASSWORD'), mount="rock-radio.mp3", name="OwnFM rock-radio", radio_rock_radio)`,
    );
    expect(liq).not.toContain('password="hackme"');
  });

  it("excludes inactive and personal stations from regeneration and slug allocation", async () => {
    const active = createStation("Same Name");
    const inactive = createStation("same-name!", false);
    const personal = createStation("Personal", true, "personal");
    pool = [track("t1")];
    fetchMock.mockResolvedValue(new Response("audio"));

    await service.regenerateAll();

    expect(scheduler.getPool).toHaveBeenCalledTimes(1);
    expect(scheduler.getPool).toHaveBeenCalledWith(active);
    const manifest = JSON.parse(
      readFileSync(join(dir, "stations.json"), "utf8"),
    );
    expect(manifest).toEqual([
      { slug: "same-name", name: "Same Name", id: active.id },
    ]);
    const liq = readFileSync(join(dir, "radio.liq"), "utf8");
    expect(liq).toContain('mount="same-name.mp3"');
    expect(liq).not.toContain("same-name-");
    expect(liq).not.toContain("personal");
    const activePlaylist = readFileSync(
      service.playlistPath("same-name"),
      "utf8",
    );
    expect(activePlaylist).toContain("# OwnFM station: Same Name");
    expect(activePlaylist).not.toContain("# OwnFM station: same-name!");
    await expect(service.regenerate(inactive)).rejects.toThrow(
      "not an active broadcast station",
    );
    await expect(service.regenerate(personal)).rejects.toThrow(
      "not an active broadcast station",
    );
  });

  it("uses the same collision-free slugs for playlists, manifest, and mounts", async () => {
    const first = createStation("My Station");
    const second = createStation("my-station!");

    await service.regenerateAll();

    const manifest = JSON.parse(
      readFileSync(join(dir, "stations.json"), "utf8"),
    ) as Array<{ id: string; slug: string }>;
    const slugs = manifest.map((entry) => entry.slug);
    expect(slugs).toHaveLength(2);
    expect(new Set(slugs).size).toBe(2);
    expect(slugs).toContain("my-station");
    expect(slugs.some((slug) => /^my-station-[a-f0-9]{6}$/.test(slug))).toBe(
      true,
    );
    const liq = readFileSync(join(dir, "radio.liq"), "utf8");
    for (const entry of manifest) {
      expect(existsSync(service.playlistPath(entry.slug))).toBe(true);
      expect(liq).toContain(`"/playlists/${entry.slug}.m3u"`);
      expect(liq).toContain(`mount="${entry.slug}.mp3"`);
    }
    expect(manifest.map((entry) => entry.id).sort()).toEqual(
      [first.id, second.id].sort(),
    );
  });

  it("downloads through unique temp files and publishes only complete responses", async () => {
    const station = createStation("Downloads");
    pool = [track("t1"), track("t2")];
    const payload = Uint8Array.from([
      0x49, 0x44, 0x33, 0x04, 0x00, 0x01, 0x02, 0x03,
    ]);
    const controllers: ReadableStreamDefaultController<Uint8Array>[] = [];
    let call = 0;
    fetchMock.mockImplementation(async () => {
      const index = call++;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controllers[index] = controller;
          controller.enqueue(payload);
        },
      });
      return new Response(body, {
        headers: { "content-length": String(payload.length) },
      });
    });

    const pending = service.regenerate(station);
    await vi.waitFor(() =>
      expect(
        readdirSync(cacheDir("downloads")).filter((f) => f.endsWith(".tmp")),
      ).toHaveLength(1),
    );
    expect(existsSync(join(cacheDir("downloads"), "t1.mp3"))).toBe(false);
    const firstTemp = readdirSync(cacheDir("downloads")).find((f) =>
      f.endsWith(".tmp"),
    )!;

    controllers[0].close();
    await vi.waitFor(() => {
      expect(existsSync(join(cacheDir("downloads"), "t1.mp3"))).toBe(true);
      expect(
        readdirSync(cacheDir("downloads")).filter((f) => f.endsWith(".tmp")),
      ).toHaveLength(1);
    });
    expect(existsSync(join(cacheDir("downloads"), "t2.mp3"))).toBe(false);
    const secondTemp = readdirSync(cacheDir("downloads")).find((f) =>
      f.endsWith(".tmp"),
    )!;
    expect(secondTemp).not.toBe(firstTemp);

    controllers[1].close();
    await pending;

    expect(readFileSync(join(cacheDir("downloads"), "t1.mp3"))).toEqual(
      Buffer.from(payload),
    );
    expect(readFileSync(join(cacheDir("downloads"), "t2.mp3"))).toEqual(
      Buffer.from(payload),
    );
    expect(
      readdirSync(cacheDir("downloads")).filter((f) => f.endsWith(".tmp")),
    ).toEqual([]);
    const playlist = readFileSync(service.playlistPath("downloads"), "utf8");
    expect(playlist).toContain(join(cacheDir("downloads"), "t1.mp3"));
    expect(playlist).toContain(join(cacheDir("downloads"), "t2.mp3"));
  });

  const invalidResponses: Array<[string, () => Response]> = [
    ["HTTP errors", () => new Response("bad gateway", { status: 502 })],
    ["missing bodies", () => new Response(null, { status: 204 })],
    ["zero-byte bodies", () => new Response(new Uint8Array(0))],
    [
      "invalid content lengths",
      () => new Response("audio", { headers: { "content-length": "invalid" } }),
    ],
    [
      "truncated bodies",
      () => new Response("partial", { headers: { "content-length": "100" } }),
    ],
    [
      "interrupted streams",
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(Uint8Array.from([0x49, 0x44, 0x33]));
              controller.error(new Error("connection lost"));
            },
          }),
        ),
    ],
  ];

  it.each(invalidResponses)(
    "cleans temp files and falls back for %s",
    async (_label, response) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const station = createStation("Invalid Download");
      pool = [track("t1")];
      fetchMock.mockResolvedValue(response());

      await service.regenerate(station);

      expect(existsSync(join(cacheDir("invalid-download"), "t1.mp3"))).toBe(
        false,
      );
      expect(
        readdirSync(cacheDir("invalid-download")).filter((f) =>
          f.endsWith(".tmp"),
        ),
      ).toEqual([]);
      const playlist = readFileSync(
        service.playlistPath("invalid-download"),
        "utf8",
      );
      expect(playlist).toContain(
        `${config.serverInternalUrl}/api/proxy/stream?url=`,
      );
      expect(playlist).not.toContain(
        join(cacheDir("invalid-download"), "t1.mp3"),
      );
    },
  );

  it("adds the broadcast proxy capability to fallback URLs", async () => {
    config.broadcastProxySecret = "dedicated-proxy-capability-secret";
    const station = createStation("Proxy Fallback");
    pool = [track("t1")];
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await service.regenerate(station);

    const playlist = readFileSync(service.playlistPath("proxy-fallback"), "utf8");
    expect(playlist).toContain("&token=dedicated-proxy-capability-secret");
    expect(playlist).toContain(encodeURIComponent("https://media.example/t1"));
  });

  it("replaces zero-byte cache files left by older downloads", async () => {
    const station = createStation("Repair Cache");
    pool = [track("t1")];
    const file = join(cacheDir("repair-cache"), "t1.mp3");
    mkdirSync(cacheDir("repair-cache"), { recursive: true });
    writeFileSync(file, "");
    const payload = Uint8Array.from([0x49, 0x44, 0x33, 0x04]);
    fetchMock.mockResolvedValue(
      new Response(payload, {
        headers: { "content-length": String(payload.length) },
      }),
    );

    await service.regenerate(station);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readFileSync(file)).toEqual(Buffer.from(payload));
  });

  it("removes manifest-owned caches and playlists for deleted, renamed, and inactive stations only", async () => {
    const renamed = createStation("Old Name");
    const deleted = createStation("Deleted Station");
    const paused = createStation("Paused Station");
    await service.regenerateAll();

    const unrelatedPlaylist = join(dir, "manual.m3u");
    const unrelatedCache = join(dir, "cache", "manual");
    const unrelatedFile = join(dir, "notes.txt");
    writeFileSync(unrelatedPlaylist, "# manually managed\n");
    mkdirSync(unrelatedCache, { recursive: true });
    writeFileSync(join(unrelatedCache, "keep.mp3"), "keep");
    writeFileSync(unrelatedFile, "keep");

    stations.patch(renamed.id, { name: "New Name" });
    stations.delete(deleted.id);
    stations.patch(paused.id, { active: false });
    await service.regenerateAll();

    expect(existsSync(service.playlistPath("old-name"))).toBe(false);
    expect(existsSync(cacheDir("old-name"))).toBe(false);
    expect(existsSync(service.playlistPath("deleted-station"))).toBe(false);
    expect(existsSync(cacheDir("deleted-station"))).toBe(false);
    expect(existsSync(service.playlistPath("paused-station"))).toBe(false);
    expect(existsSync(cacheDir("paused-station"))).toBe(false);
    expect(existsSync(service.playlistPath("new-name"))).toBe(true);
    expect(existsSync(cacheDir("new-name"))).toBe(true);
    expect(readFileSync(unrelatedPlaylist, "utf8")).toBe(
      "# manually managed\n",
    );
    expect(readFileSync(join(unrelatedCache, "keep.mp3"), "utf8")).toBe("keep");
    expect(readFileSync(unrelatedFile, "utf8")).toBe("keep");
    const manifest = JSON.parse(
      readFileSync(join(dir, "stations.json"), "utf8"),
    );
    expect(manifest).toEqual([
      { slug: "new-name", name: "New Name", id: renamed.id },
    ]);
  });
});
