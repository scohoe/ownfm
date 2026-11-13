import { mkdirSync, writeFileSync, existsSync, createWriteStream } from "node:fs";
import { join } from "node:path";
import type { Db } from "../db.js";
import type { Station } from "../connectors/types.js";
import { StationService } from "../stations/service.js";
import { Scheduler } from "../stations/scheduler.js";
import { config } from "../config.js";

export function slugify(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  if (base.length > 0) return base;
  return `station-${id.slice(0, 6)}`;
}

export function isBroadcast(station: Station): boolean {
  return station.mode === "broadcast" || station.mode === "both";
}

export class BroadcastService {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private stations: StationService,
    private scheduler: Scheduler,
    private playlistDir: string = config.playlistDir,
    private icecastPublicUrl: string = config.icecastPublicUrl,
    private cacheTracks: boolean = true,
  ) {
    mkdirSync(playlistDir, { recursive: true });
  }

  mountUrl(slug: string): string {
    return `${this.icecastPublicUrl}/${slug}.mp3`;
  }

  playlistPath(slug: string): string {
    return join(this.playlistDir, `${slug}.m3u`);
  }

  async regenerate(station: Station): Promise<{ slug: string; trackCount: number; path: string }> {
    if (!isBroadcast(station)) throw new Error("station is not a broadcast station");
    const slug = slugify(station.name, station.id);
    const pool = await this.scheduler.getPool(station);
    const lines = ["#EXTM3U", `# OwnFM station: ${station.name}`];

    if (!this.cacheTracks) {
      // Tests / no-cache mode: emit remote (proxied) URLs, original M1 behaviour.
      const batch = pool.slice(0, 200);
      for (const t of batch) lines.push(t.playUrl);
    } else {
      // Cache tracks locally so Liquidsoap plays files from disk instead of
      // fetching from remote media servers (which can time out / get rate-limited).
      const batch = pool.slice(0, 8);
      const cacheDir = join(this.playlistDir, "cache", slug);
      mkdirSync(cacheDir, { recursive: true });
      for (const t of batch) {
        const file = join(cacheDir, `${t.id}.mp3`);
        // download if not cached
        try {
          if (!existsSync(file)) {
            const res = await fetch(t.playUrl);
            if (!res.ok || !res.body) throw new Error(`fetch ${res.status}`);
            const ws = createWriteStream(file);
            const reader = res.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              ws.write(Buffer.from(value));
            }
            ws.end();
            await new Promise<void>((resolve, reject) => { ws.on("finish", () => resolve()); ws.on("error", reject); });
          }
          lines.push(file);
        } catch (e) {
          console.warn(`[broadcast] cache failed for ${t.id}:`, (e as Error).message);
          // fall back to proxied remote URL
          const proxied = `${config.serverInternalUrl}/api/proxy/stream?url=${encodeURIComponent(t.playUrl)}`;
          lines.push(proxied);
        }
        // small delay to avoid rate-limiting the media server
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    const path = this.playlistPath(slug);
    writeFileSync(path, lines.join("\n") + "\n", "utf8");

    // maintain stations.json manifest for multi-station liquidsoap rebuilds
    try {
      const all = this.stations.list().filter(isBroadcast);
      const manifest = all.map((s) => ({ slug: slugify(s.name, s.id), name: s.name, id: s.id }));
      writeFileSync(join(this.playlistDir, "stations.json"), JSON.stringify(manifest, null, 2), "utf8");
    } catch {
      // best effort
    }
    // keep Liquidsoap engine config in sync
    try {
      this.regenerateEngineConfig();
    } catch (e) {
      console.warn("[broadcast] regenerateEngineConfig failed:", (e as Error).message);
    }
    const trackCount = lines.length - 2;
    return { slug, trackCount, path };
  }

  async regenerateAll(): Promise<void> {
    const broadcastStations = this.stations.list().filter(isBroadcast);
    for (const s of broadcastStations) {
      try {
        await this.regenerate(s);
      } catch (e) {
        console.warn(`[broadcast] regenerate ${s.id} failed:`, (e as Error).message);
      }
    }
    // keep the Liquidsoap engine config in sync so new stations get a mount
    // without a manual rebuild-liq + restart
    try {
      this.regenerateEngineConfig();
    } catch (e) {
      console.warn("[broadcast] regenerateEngineConfig failed:", (e as Error).message);
    }
  }

  /** Writes /playlists/radio.liq describing one Liquidsoap mount per broadcast station.
   *  A watcher in the liquidsoap container restarts Liquidsoap when this file changes. */
  regenerateEngineConfig(): void {
    const broadcastStations = this.stations.list().filter(isBroadcast);
    const safeVar = (slug: string) => {
      let v = slug.replace(/[^A-Za-z0-9_]/g, "_");
      if (!v || /^[0-9]/.test(v)) v = "s_" + v;
      return v;
    };
    const lines: string[] = [
      "settings.log.level.set(3)",
      "settings.request.timeout.set(120.)",
      "settings.http.normalize_url.set(false)",
      "",
    ];
    if (broadcastStations.length === 0) {
      // keep a harmless default mount so Liquidsoap can start
      lines.push("radio = blank()");
      lines.push('output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="station.mp3", name="OwnFM", radio)');
    } else {
      for (const s of broadcastStations) {
        const slug = slugify(s.name, s.id);
        const v = safeVar(slug);
        lines.push(`# Station: ${slug}`);
        lines.push(`music_${v} = playlist(mode="normal", reload=60, reload_mode="watch", "/playlists/${slug}.m3u")`);
            lines.push(`radio_${v} = mksafe(music_${v})`);
        lines.push(`output.icecast(%mp3(bitrate=192, samplerate=44100, stereo=true), host="icecast", port=8000, password="hackme", mount="${slug}.mp3", name="OwnFM ${slug}", radio_${v})`);
        lines.push("");
      }
    }
    writeFileSync(join(this.playlistDir, "radio.liq"), lines.join("\n") + "\n", "utf8");
  }

  startRefresher(minutes: number = config.playlistRefreshMinutes): void {
    if (this.timer) return;
    const ms = Math.max(1, minutes) * 60 * 1000;
    this.timer = setInterval(() => {
      this.regenerateAll().catch((e) => console.warn("[broadcast] refresh failed:", e));
    }, ms);
    // initial run (fire and forget)
    this.regenerateAll().catch((e) => console.warn("[broadcast] initial refresh failed:", e));
  }

  stopRefresher(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
