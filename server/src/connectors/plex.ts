import type { Connection, Connector, Genre, LibraryMeta, PlaylistRef, Track, StationRules } from "./types.js";

export class PlexConnector implements Connector {
  readonly type = "plex" as const;
  private conn: Connection;
  private sectionId: string | null = null;

  constructor(conn: Connection) { this.conn = conn; }

  private baseUrl(): string { return this.conn.baseUrl.replace(/\/+$/, ""); }
  private token(): string {
    const t = this.conn.auth.plexToken ?? this.conn.auth.token;
    if (!t) throw new Error("plex connection missing plexToken");
    return t;
  }
  private async request(path: string): Promise<any> {
    const url = this.baseUrl() + path + (path.includes("?") ? "&" : "?") + `X-Plex-Token=${encodeURIComponent(this.token())}`;
    const res = await fetch(url, { headers: { "Accept": "application/json", "X-Plex-Token": this.token() } });
    if (!res.ok) throw new Error(`plex ${path} http ${res.status}`);
    const text = await res.text();
    // Plex returns XML by default; request JSON via Accept header (above) — parse
    try { return JSON.parse(text); } catch { return text; }
  }

  private async getMusicSectionId(): Promise<string> {
    if (this.sectionId) return this.sectionId;
    const data = await this.request("/library/sections");
    const sections = data?.MediaContainer?.Directory ?? [];
    const music = sections.find((s: any) => s.type === "artist" || s.type === "music" || /music/i.test(s.title));
    if (!music) throw new Error("no music library section found");
    this.sectionId = String(music.key);
    return this.sectionId;
  }

  async test(): Promise<{ ok: boolean; serverVersion?: string; error?: string }> {
    try {
      const data = await this.request("/library/sections");
      return { ok: Array.isArray(data?.MediaContainer?.Directory), serverVersion: "plex" };
    } catch (e) { return { ok: false, error: (e as Error).message }; }
  }

  async getLibraryMeta(): Promise<LibraryMeta> {
    const sid = await this.getMusicSectionId();
    // genres
    const gData = await this.request(`/library/sections/${sid}/genre`);
    const genres: Genre[] = (gData?.MediaContainer?.Directory ?? []).map((g: any) => ({
      name: g.title ?? g.tag, albumCount: 0, songCount: g.size ?? 0,
    }));
    // decades
    const decadesSet = new Set<number>();
    try {
      const all = await this.request(`/library/sections/${sid}/all?type=10&X-Plex-Container-Start=0&X-Plex-Container-Size=500`);
      for (const it of all?.MediaContainer?.Metadata ?? []) {
        const y = Number(it.year);
        if (Number.isFinite(y) && y > 1900) decadesSet.add(Math.floor(y / 10) * 10);
      }
    } catch {}
    const decades = [...decadesSet].sort((a, b) => a - b);
    // playlists
    let playlists: PlaylistRef[] = [];
    try {
      const pData = await this.request("/playlists");
      playlists = (pData?.MediaContainer?.Metadata ?? []).map((p: any) => ({
        id: String(p.ratingKey), name: p.title, trackCount: p.leafCount ?? 0,
      }));
    } catch {}
    return { genres, decades, playlists };
  }

  private toTrack(it: any): Track {
    const part = it?.Media?.[0]?.Part?.[0];
    const partKey = part?.key ?? "";
    const streamUrl = partKey ? `${this.baseUrl()}${partKey}?X-Plex-Token=${encodeURIComponent(this.token())}` : "";
    const genres: string[] = (it.Genre ?? []).map((g: any) => g.tag);
    return {
      connId: this.conn.id,
      id: String(it.ratingKey),
      key: `${this.conn.id}:${it.ratingKey}`,
      artist: it.grandparentTitle ?? it.originalTitle ?? "Unknown Artist",
      album: it.parentTitle ?? "Unknown Album",
      title: it.title ?? "Unknown Title",
      genre: genres[0] ?? "",
      year: it.year != null ? Number(it.year) : null,
      durationSec: it.duration ? Math.round(it.duration / 1000) : 0,
      coverUrl: it.thumb ? `${this.baseUrl()}${it.thumb}?X-Plex-Token=${encodeURIComponent(this.token())}` : null,
      playUrl: streamUrl,
      playCount: 0,
      rating: null,
      weight: 1,
    };
  }

  private async fetchTracks(params: Record<string, string>): Promise<any[]> {
    const sid = await this.getMusicSectionId();
    const qs = new URLSearchParams({ type: "10", "X-Plex-Container-Start": "0", "X-Plex-Container-Size": "500", ...params });
    const data = await this.request(`/library/sections/${sid}/all?${qs.toString()}`);
    return data?.MediaContainer?.Metadata ?? [];
  }

  private async fetchPlaylistTracks(playlistId: string): Promise<any[]> {
    const data = await this.request(`/playlists/${playlistId}/items`);
    return data?.MediaContainer?.Metadata ?? [];
  }

  async resolvePool(rules: StationRules): Promise<Track[]> {
    const pool = new Map<string, { track: Track; weight: number }>();
    const add = (it: any, w: number) => {
      const t = this.toTrack(it);
      t.weight = w;
      const ex = pool.get(t.key);
      if (ex) ex.weight += w;
      else pool.set(t.key, { track: t, weight: w });
    };

    for (const rule of rules.include) {
      const w = rule.weight > 0 ? rule.weight : 1;
      let items: any[] = [];
      try {
        switch (rule.type) {
          case "genre":
            items = await this.fetchTracks({ genre: rule.value });
            break;
          case "artist":
            items = await this.fetchTracks({ "artist.title": rule.value });
            break;
          case "decade": {
            const d = Number(rule.value);
            if (Number.isFinite(d)) items = await this.fetchTracks({ "year>=": String(d), "year<=": String(d + 9) });
            break;
          }
          case "playlist":
            items = await this.fetchPlaylistTracks(rule.value);
            break;
          case "all":
            items = await this.fetchTracks({});
            break;
        }
      } catch (e) { console.warn(`[plex] rule ${rule.type}:${rule.value} failed:`, (e as Error).message); }
      for (const it of items) add(it, w);
    }

    const excluded = new Set<string>();
    for (const rule of rules.exclude) {
      let items: any[] = [];
      try {
        switch (rule.type) {
          case "genre": items = await this.fetchTracks({ genre: rule.value }); break;
          case "artist": items = await this.fetchTracks({ "artist.title": rule.value }); break;
          case "decade": { const d = Number(rule.value); if (Number.isFinite(d)) items = await this.fetchTracks({ "year>=": String(d), "year<=": String(d + 9) }); break; }
          case "playlist": items = await this.fetchPlaylistTracks(rule.value); break;
          case "all": items = await this.fetchTracks({}); break;
        }
      } catch {}
      for (const it of items) excluded.add(`${this.conn.id}:${it.ratingKey}`);
    }
    for (const k of excluded) pool.delete(k);

    return [...pool.values()].map((v) => { v.track.weight = v.weight; return v.track; });
  }

  streamUrl(track: Track): string { return track.playUrl; }
}

export function createPlexConnector(conn: Connection): Connector {
  return new PlexConnector(conn);
}
