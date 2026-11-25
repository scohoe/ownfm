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

/** How much of a station's pool to cache locally and hand to Liquidsoap. */
const CACHE_TRACK_LIMIT = 200;
/** Pause between cache downloads to avoid hammering media servers. */
const CACHE_DELAY_MS = 25;

/** EXTINF line gives Liquidsoap a real title for each track (surfaced as ICY metadata). */
function extInf(t: Track): string {
  const clean = (v: unknown) => String(v ?? "").replace(/[\r\n]+/g, " ").trim();
  const artist = clean(t.artist);
  const title = clean(t.title);
  const label = artist && title ? `${artist} - ${title}` : (title || artist || "Unknown");
  return `#EXTINF:${Math.max(0, Math.round(t.durationSec || 0))},${label}`;
}

function decodeEntitiesOnce(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function decodeEntities(s: string): string {
  // Icecast admin stats double-escape entities (e.g. &amp;#8217;), so decode
  // repeatedly until the string stops changing.
  let prev = s;
  let cur = decodeEntitiesOnce(s);
  while (cur !== prev) {
    prev = cur;
    cur = decodeEntitiesOnce(cur);
  }
  return cur;
}

function normalizeTitle(s: string): string {
  return decodeEntities(s)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^streamtitle\s*=\s*['"]?|['"]?$/g, "")
    .trim();
}

/** Looser normalization used as a fallback for punctuation/whitespace differences. */
function looseTitle(s: string): string {
  return normalizeTitle(s)
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Match an ICY StreamTitle to a track. Liquidsoap HTML-escapes metadata, so decode it first. */
export function findTrackByIcyTitle(tracks: Track[], title: string): number {
  const target = normalizeTitle(title);
  // Direct match on "artist - title" or title alone.
  let idx = tracks.findIndex((t) =>
    normalizeTitle(`${t.artist ?? ""} - ${t.title ?? ""}`) === target ||
    normalizeTitle(t.title ?? "") === target
  );
  if (idx >= 0) return idx;
  // Fallback: match on the title portion after " - " if present, in case the
  // source title uses a different artist separator or omits the artist.
  if (target.includes(" - ")) {
    const titlePart = target.split(" - ").slice(1).join(" - ").trim();
    idx = tracks.findIndex((t) => normalizeTitle(t.title ?? "") === titlePart);
    if (idx >= 0) return idx;
  }
  // Loose fallback: ignore punctuation differences (smart quotes, dashes, etc.).
  const looseTarget = looseTitle(title);
  idx = tracks.findIndex((t) =>
    looseTitle(`${t.artist ?? ""} - ${t.title ?? ""}`) === looseTarget ||
    looseTitle(t.title ?? "") === looseTarget
  );
  if (idx >= 0) return idx;
  if (looseTarget.includes(" - ")) {
    const titlePart = looseTarget.split(" - ").slice(1).join(" - ").trim();
    idx = tracks.findIndex((t) => looseTitle(t.title ?? "") === titlePart);
    if (idx >= 0) return idx;
  }
  return -1;
}

export class BroadcastService {
  private timer: NodeJS.Timeout | null = null;
  private metadataTimer: NodeJS.Timeout | null = null;
  private nowPlayingState = new Map<string, { tracks: Track[]; startedAt: string }>();
  /** Authoritative current track, read from Icecast's ICY metadata (what Liquidsoap is actually playing). */
  private icyNowPlaying = new Map<string, { title: string; since: number; lastSeen: number }>();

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
      for (const t of batch) lines.push(extInf(t), t.playUrl);
    } else {
      // Cache tracks locally so Liquidsoap plays files from disk instead of
      // fetching from remote media servers (which can time out / get rate-limited).
      const batch = pool.slice(0, CACHE_TRACK_LIMIT);
      playedTracks = batch;
      const cacheDir = join(this.playlistDir, "cache", slug);
      mkdirSync(cacheDir, { recursive: true });
      const deadline = Date.now() + 45000;
      for (const t of batch) {
        const file = join(cacheDir, `${t.id}.mp3`);
        // download if not cached (and within time budget)
        try {
          if (!existsSync(file) && Date.now() < deadline) {
            const res = await fetch(t.playUrl, { signal: AbortSignal.timeout(10000) });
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
          if (existsSync(file)) {
            lines.push(extInf(t), file);
          } else {
            const proxied = `${config.serverInternalUrl}/api/proxy/stream?url=${encodeURIComponent(t.playUrl)}`;
            lines.push(extInf(t), proxied);
          }
        } catch (e) {
          console.warn(`[broadcast] cache failed for ${t.id}:`, (e as Error).message);
          // fall back to proxied remote URL
          const proxied = `${config.serverInternalUrl}/api/proxy/stream?url=${encodeURIComponent(t.playUrl)}`;
          lines.push(extInf(t), proxied);
        }
        // small delay to avoid rate-limiting the media server
        await new Promise((r) => setTimeout(r, CACHE_DELAY_MS));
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
    const trackCount = playedTracks.length;
    // Track order for fallback position estimates; preserve startedAt when the
    // list is unchanged. The authoritative track now comes from ICY metadata.
    const prev = this.nowPlayingState.get(station.id);
    const sameTracks = !!prev && prev.tracks.length === playedTracks.length
      && prev.tracks.every((t, i) => t.key === playedTracks[i]?.key);
    const startedAt = sameTracks && prev ? prev.startedAt : new Date().toISOString();
    this.nowPlayingState.set(station.id, { tracks: playedTracks, startedAt });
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

  /** Read the first ICY metadata block from the live mount. Liquidsoap sends
   *  the real title of the file it is playing (from the m3u EXTINF entry). */
  async pollIcyMetadata(station: Station): Promise<void> {
    if (!isBroadcast(station)) return;
    const slug = slugify(station.name, station.id);
    const mount = `/${slug}.mp3`;

    // Prefer Icecast's admin stats: they report the source's CURRENT title without
    // the burst-buffer staleness that affects ICY stream polling.
    try {
      const auth = Buffer.from(`admin:${config.icecastAdminPassword}`).toString("base64");
      const res = await fetch(`${config.icecastInternalUrl}/admin/stats`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const xml = await res.text();
        const mountRe = new RegExp(`<source[^>]*mount=["']${mount.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}["'][^>]*>([\\s\\S]*?)</source>`, "i");
        const blockMatch = mountRe.exec(xml);
        // Only trust a title that came from THIS mount's <source> block.
        // Falling back to the whole document risks picking up a different mount
        // or the server-level title and showing the wrong track.
        if (blockMatch) {
          const titleMatch = /<title>([^<]*)<\/title>/i.exec(blockMatch[1]);
          const title = titleMatch?.[1]?.trim();
          if (title) {
            const prev = this.icyNowPlaying.get(station.id);
            const now = Date.now();
            if (prev?.title !== title) {
              this.icyNowPlaying.set(station.id, { title, since: now, lastSeen: now });
            } else if (prev) {
              this.icyNowPlaying.set(station.id, { title: prev.title, since: prev.since, lastSeen: now });
            } else {
              this.icyNowPlaying.set(station.id, { title, since: now, lastSeen: now });
            }
            return;
          }
        }
      }
    } catch {
      // fall through to ICY stream parsing
    }

    // Fallback: parse the first ICY metadata block from the live mount.
    let res: Response;
    try {
      res = await fetch(`${config.icecastInternalUrl}/${slug}.mp3`, {
        headers: { "Icy-MetaData": "1" },
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      return;
    }
    const metaint = Number(res.headers.get("icy-metaint") || 0);
    if (!res.ok || !res.body || !metaint) {
      try { await res.body?.cancel(); } catch {}
      return;
    }
    const reader = res.body.getReader();
    let buf = new Uint8Array(0);
    const need = (n: number) => {
      const append = async (): Promise<boolean> => {
        const { done, value } = await reader.read();
        if (done) return false;
        const next = new Uint8Array(buf.length + value.length);
        next.set(buf);
        next.set(value, buf.length);
        buf = next;
        return true;
      };
      return (async () => {
        while (buf.length < n) if (!(await append())) return false;
        return true;
      })();
    };
    try {
      if (!(await need(metaint + 1))) return;
      const metaLen = buf[metaint] * 16;
      if (!metaLen || !(await need(metaint + 1 + metaLen))) return;
      const meta = Buffer.from(buf.subarray(metaint + 1, metaint + 1 + metaLen)).toString("utf8");
      const match = /StreamTitle\s*=\s*'([^']*)'/i.exec(meta);
      const title = match?.[1]?.trim();
      if (!title) return;
      const prev = this.icyNowPlaying.get(station.id);
      const now = Date.now();
      if (prev?.title !== title) {
        this.icyNowPlaying.set(station.id, { title, since: now, lastSeen: now });
      } else if (prev) {
        this.icyNowPlaying.set(station.id, { title: prev.title, since: prev.since, lastSeen: now });
      } else {
        this.icyNowPlaying.set(station.id, { title, since: now, lastSeen: now });
      }
    } catch {
      // Icecast may close the probing connection; ignore.
    } finally {
      try { await reader.cancel(); } catch {}
    }
  }

  startMetadataUpdater(): void {
    if (this.metadataTimer) return;
    const tick = () => {
      const stations = this.stations.list().filter(isBroadcast);
      for (const s of stations) this.pollIcyMetadata(s).catch(() => {});
    };
    tick();
    this.metadataTimer = setInterval(tick, 3000);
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

    // Prefer what Icecast says is on air (from Liquidsoap) over a time estimate.
    const icy = this.icyNowPlaying.get(station.id);
    // Keep using the last ICY title as long as the poller is still alive (lastSeen
    // fresh). `since` only marks when the current track started, for position.
    if (icy && Date.now() - icy.lastSeen < 15000) {
      const idx = findTrackByIcyTitle(state.tracks, icy.title);
      if (idx >= 0) {
        const t = state.tracks[idx];
        const pos = Math.max(0, (Date.now() - icy.since) / 1000);
        return {
          track: t,
          index: idx,
          positionSec: t.durationSec ? Math.min(pos, t.durationSec) : pos,
          totalSec: total,
          startedAt: state.startedAt,
          tracks: state.tracks,
        };
      }
    }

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
