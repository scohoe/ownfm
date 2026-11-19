import { mkdirSync, writeFileSync, existsSync, createWriteStream, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "../db.js";
import type { Station, Track } from "../connectors/types.js";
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
  private metadataTimer: NodeJS.Timeout | null = null;
  private nowPlayingState = new Map<string, { tracks: Track[]; startedAt: string }>();
  private lastMetadata = new Map<string, string>();

  constructor(
    private stations: StationService,
    private scheduler: Scheduler,
    private playlistDir: string = config.playlistDir,
    private icecastPublicUrl: string = config.icecastPublicUrl,
    private cacheTracks: boolean = true,
    private streamQuality: () => { bitrateKbps: number; sampleRate: number; channels: number } = () => ({ bitrateKbps: 192, sampleRate: 44100, channels: 2 }),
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

    let playedTracks: Track[] = [];
    if (!this.cacheTracks) {
      // Tests / no-cache mode: emit remote (proxied) URLs, original M1 behaviour.
      const batch = pool.slice(0, 200);
      playedTracks = batch;
      for (const t of batch) lines.push(t.playUrl);
    } else {
      // Cache tracks locally so Liquidsoap plays files from disk instead of
      // fetching from remote media servers (which can time out / get rate-limited).
      const batch = pool.slice(0, 8);
      playedTracks = batch;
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
    const content = lines.join("\n") + "\n";
    // Only rewrite when content changed: rewriting touches mtime and makes
    // Liquidsoap reload/restart the playlist mid-track.
    let changed = true;
    try { if (existsSync(path) && readFileSync(path, "utf8") === content) changed = false; } catch {}
    if (changed) writeFileSync(path, content, "utf8");

    // maintain stations.json manifest for multi-station liquidsoap rebuilds
    try {
      const all = this.stations.list().filter(isBroadcast);
      const manifest = all.map((s) => ({ slug: slugify(s.name, s.id), name: s.name, id: s.id }));
      const manifestPath = join(this.playlistDir, "stations.json");
      const manifestContent = JSON.stringify(manifest, null, 2) + "\n";
      let manifestChanged = true;
      try { if (existsSync(manifestPath) && readFileSync(manifestPath, "utf8") === manifestContent) manifestChanged = false; } catch {}
      if (manifestChanged) writeFileSync(manifestPath, manifestContent, "utf8");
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
    // track current-track state for now-playing metadata; preserve startedAt
    // when the track list is unchanged so playback position/metadata don't reset.
    const prev = this.nowPlayingState.get(station.id);
    const sameTracks = !!prev && prev.tracks.length === playedTracks.length
      && prev.tracks.every((t, i) => t.key === playedTracks[i]?.key);
    const startedAt = sameTracks && prev ? prev.startedAt : new Date().toISOString();
    this.nowPlayingState.set(station.id, { tracks: playedTracks, startedAt });
    // push initial ICY metadata to the mount (best effort)
    this.pushMetadata(station).catch(() => {});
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
    const q = this.streamQuality();
    const stereo = q.channels >= 2 ? "true" : "false";
    const encoder = `%mp3(bitrate=${q.bitrateKbps}, samplerate=${q.sampleRate}, stereo=${stereo})`;
    if (broadcastStations.length === 0) {
      // keep a harmless default mount so Liquidsoap can start
      lines.push("radio = blank()");
      lines.push(`output.icecast(${encoder}, host="icecast", port=8000, password="hackme", mount="station.mp3", name="OwnFM", radio)`);
    } else {
      for (const s of broadcastStations) {
        const slug = slugify(s.name, s.id);
        const v = safeVar(slug);
        lines.push(`# Station: ${slug}`);
        lines.push(`music_${v} = playlist(mode="normal", reload=0, reload_mode="watch", "/playlists/${slug}.m3u")`);
            lines.push(`radio_${v} = mksafe(music_${v})`);
        lines.push(`output.icecast(${encoder}, host="icecast", port=8000, password="hackme", mount="${slug}.mp3", name="OwnFM ${slug}", radio_${v})`);
        lines.push("");
      }
    }
    const liqPath = join(this.playlistDir, "radio.liq");
    const liqContent = lines.join("\n") + "\n";
    let liqChanged = true;
    try { if (existsSync(liqPath) && readFileSync(liqPath, "utf8") === liqContent) liqChanged = false; } catch {}
    if (liqChanged) writeFileSync(liqPath, liqContent, "utf8");
  }

  async pushMetadata(station: Station): Promise<void> {
    if (!isBroadcast(station)) return;
    const np = this.nowPlaying(station);
    const track = np.track;
    if (!track) return;
    const key = `${track.artist ?? ""}::${track.title ?? ""}`;
    if (this.lastMetadata.get(station.id) === key) return;
    const slug = slugify(station.name, station.id);
    const song = `${track.artist ?? ""} - ${track.title ?? ""}`.trim();
    if (!song || song === "-") return;
    const url = `${config.icecastInternalUrl}/admin/metadata?mount=/${slug}.mp3&mode=updinfo&song=${encodeURIComponent(song)}`;
    try {
      const auth = "Basic " + Buffer.from(`admin:${config.icecastAdminPassword}`).toString("base64");
      const res = await fetch(url, { headers: { Authorization: auth } });
      if (res.ok) this.lastMetadata.set(station.id, key);
    } catch {
      // best effort; Icecast may be unreachable (tests)
    }
  }

  startMetadataUpdater(): void {
    if (this.metadataTimer) return;
    const tick = () => {
      const stations = this.stations.list().filter(isBroadcast);
      for (const s of stations) this.pushMetadata(s).catch(() => {});
    };
    tick();
    this.metadataTimer = setInterval(tick, 15000);
  }

  stopMetadataUpdater(): void {
    if (this.metadataTimer) {
      clearInterval(this.metadataTimer);
      this.metadataTimer = null;
    }
  }

  nowPlaying(station: Station): { track: Track | null; index: number; positionSec: number; totalSec: number; startedAt: string | null; tracks: Track[] } {
    const state = this.nowPlayingState.get(station.id);
    if (!state || !state.tracks.length) {
      return { track: null, index: -1, positionSec: 0, totalSec: 0, startedAt: null, tracks: [] };
    }
    const total = state.tracks.reduce((s, t) => s + (t.durationSec || 0), 0);
    if (total <= 0) {
      return { track: state.tracks[0], index: 0, positionSec: 0, totalSec: 0, startedAt: state.startedAt, tracks: state.tracks };
    }
    const elapsed = (Date.now() - Date.parse(state.startedAt)) / 1000;
    const pos = ((elapsed % total) + total) % total;
    let acc = 0;
    let idx = 0;
    for (let i = 0; i < state.tracks.length; i++) {
      const d = state.tracks[i].durationSec || 0;
      if (pos < acc + d) { idx = i; break; }
      acc += d;
      if (i === state.tracks.length - 1) idx = i;
    }
    return {
      track: state.tracks[idx],
      index: idx,
      positionSec: Math.max(0, pos - (state.tracks.slice(0, idx).reduce((s, t) => s + (t.durationSec || 0), 0))),
      totalSec: total,
      startedAt: state.startedAt,
      tracks: state.tracks,
    };
  }

  startRefresher(minutes: number = config.playlistRefreshMinutes): void {
    if (this.timer) return;
    const ms = Math.max(1, minutes) * 60 * 1000;
    this.timer = setInterval(() => {
      this.regenerateAll().catch((e) => console.warn("[broadcast] refresh failed:", e));
    }, ms);
    // initial run (fire and forget)
    this.regenerateAll().catch((e) => console.warn("[broadcast] initial refresh failed:", e));
    // keep ICY now-playing metadata in sync with the mount
    this.startMetadataUpdater();
  }

  stopRefresher(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopMetadataUpdater();
  }
}
