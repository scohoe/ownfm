import { mkdirSync, writeFileSync } from "node:fs";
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
    // write a shuffled, weighted batch (cap 200) so Liquidsoap has a long runway
    const batch = pool.slice(0, 200);
    const lines = ["#EXTM3U", `# OwnFM station: ${station.name}`];
    for (const t of batch) lines.push(t.playUrl);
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
    return { slug, trackCount: batch.length, path };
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
