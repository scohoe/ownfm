import type {
  Connection,
  Connector,
  Genre,
  LibraryMeta,
  PlaylistRef,
  Track,
  StationRules,
} from "./types.js";

export class PlexConnector implements Connector {
  readonly type = "plex" as const;
  private conn: Connection;
  private sectionId: string | null = null;

  constructor(conn: Connection) {
    this.conn = conn;
  }

  private baseUrl(): string {
    return this.conn.baseUrl.replace(/\/+$/, "");
  }
  private token(): string {
    const t = this.conn.auth.plexToken ?? this.conn.auth.token;
    if (!t) throw new Error("plex connection missing plexToken");
    return t;
  }
  private async request(path: string): Promise<any> {
    const url =
      this.baseUrl() +
      path +
      (path.includes("?") ? "&" : "?") +
      `X-Plex-Token=${encodeURIComponent(this.token())}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json", "X-Plex-Token": this.token() },
    });
    if (!res.ok) throw new Error(`plex ${path} http ${res.status}`);
    const text = await res.text();
    // Plex returns XML by default; request JSON via Accept header (above) — parse
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  private async getMusicSectionId(): Promise<string> {
    if (this.sectionId) return this.sectionId;
    const data = await this.request("/library/sections");
    const sections = data?.MediaContainer?.Directory ?? [];
    const music = sections.find(
      (s: any) =>
        s.type === "artist" || s.type === "music" || /music/i.test(s.title),
    );
    if (!music) throw new Error("no music library section found");
    this.sectionId = String(music.key);
    return this.sectionId;
  }

  async test(): Promise<{
    ok: boolean;
    serverVersion?: string;
    error?: string;
  }> {
    try {
      const data = await this.request("/library/sections");
      return {
        ok: Array.isArray(data?.MediaContainer?.Directory),
        serverVersion: "plex",
      };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  async getLibraryMeta(): Promise<LibraryMeta> {
    const sid = await this.getMusicSectionId();
    // genres
    const gData = await this.request(`/library/sections/${sid}/genre`);
    const genres: Genre[] = (gData?.MediaContainer?.Directory ?? []).map(
      (g: any) => ({
        name: g.title ?? g.tag,
        albumCount: 0,
        songCount: g.size ?? 0,
      }),
    );
    // decades
    const decadesSet = new Set<number>();
    try {
      const all = await this.request(
        `/library/sections/${sid}/all?type=10&X-Plex-Container-Start=0&X-Plex-Container-Size=500`,
      );
      for (const it of all?.MediaContainer?.Metadata ?? []) {
        const y = Number(it.year);
        if (Number.isFinite(y) && y > 1900)
          decadesSet.add(Math.floor(y / 10) * 10);
      }
    } catch {}
    const decades = [...decadesSet].sort((a, b) => a - b);
    // playlists
    let playlists: PlaylistRef[] = [];
    try {
      const pData = await this.request("/playlists");
      playlists = (pData?.MediaContainer?.Metadata ?? []).map((p: any) => ({
        id: String(p.ratingKey),
        name: p.title,
        trackCount: p.leafCount ?? 0,
      }));
    } catch {}
    return { genres, decades, playlists };
  }

  private toTrack(it: any): Track {
    const part = it?.Media?.[0]?.Part?.[0];
    const partKey = part?.key ?? "";
    const streamUrl = partKey
      ? `${this.baseUrl()}${partKey}?X-Plex-Token=${encodeURIComponent(this.token())}`
      : "";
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
      coverUrl: it.thumb
        ? `${this.baseUrl()}${it.thumb}?X-Plex-Token=${encodeURIComponent(this.token())}`
        : null,
      playUrl: streamUrl,
      playCount: Number(it.viewCount ?? 0),
      rating: it.userRating != null ? Number(it.userRating) : null,
      bitrate:
        part?.bitrate != null
          ? Number(part.bitrate)
          : it.Media?.[0]?.bitrate != null
            ? Number(it.Media[0].bitrate)
            : null,
      format: part?.container ?? it.Media?.[0]?.container ?? null,
      favorite: it.favorite === true || it.favourite === true,
      addedAt: it.addedAt
        ? new Date(Number(it.addedAt) * 1000).toISOString()
        : null,
      lastPlayedAt: it.lastViewedAt
        ? new Date(Number(it.lastViewedAt) * 1000).toISOString()
        : null,
      weight: 1,
    };
  }

  private async fetchTracks(params: Record<string, string>): Promise<any[]> {
    const sid = await this.getMusicSectionId();
    const qs = new URLSearchParams({
      type: "10",
      "X-Plex-Container-Start": "0",
      "X-Plex-Container-Size": "500",
      ...params,
    });
    const data = await this.request(
      `/library/sections/${sid}/all?${qs.toString()}`,
    );
    return data?.MediaContainer?.Metadata ?? [];
  }

  private async fetchPlaylistTracks(playlistId: string): Promise<any[]> {
    const data = await this.request(`/playlists/${playlistId}/items`);
    return data?.MediaContainer?.Metadata ?? [];
  }

  private rangeBounds(rule: any): { min?: number; max?: number } {
    let min = rule.min ?? undefined;
    let max = rule.max ?? undefined;
    if (min == null && max == null) {
      const v = String(rule.value ?? "").trim();
      if (v && (v.includes("-") || v.includes(".."))) {
        const parts = v
          .split(/-|\.\./)
          .map((x) => x.trim())
          .filter(Boolean);
        if (parts.length >= 1 && Number.isFinite(Number(parts[0])))
          min = Number(parts[0]);
        if (parts.length >= 2 && Number.isFinite(Number(parts[1])))
          max = Number(parts[1]);
      } else if (/^>=/.test(v)) {
        const n = Number(v.replace(/^>=/, "").trim());
        if (Number.isFinite(n)) min = n;
      } else if (/^<=/.test(v)) {
        const n = Number(v.replace(/^<=/, "").trim());
        if (Number.isFinite(n)) max = n;
      } else if (/^>/.test(v)) {
        const n = Number(v.replace(/^>/, "").trim());
        if (Number.isFinite(n)) min = n + 1;
      } else if (/^</.test(v)) {
        const n = Number(v.replace(/^</, "").trim());
        if (Number.isFinite(n)) max = n - 1;
      } else if (v && v !== "*") {
        const n = Number(v);
        if (Number.isFinite(n)) {
          min = n;
          max = n;
        }
      }
    }
    return { min, max };
  }

  private inRange(val: number | null | undefined, rule: any): boolean {
    if (val == null) return false;
    const { min, max } = this.rangeBounds(rule);
    if (min != null && val < min) return false;
    if (max != null && val > max) return false;
    return true;
  }

  private withinDays(
    dateStr: string | null | undefined,
    days: number,
  ): boolean {
    if (!dateStr) return false;
    const d = new Date(dateStr).getTime();
    if (!Number.isFinite(d)) return false;
    const cutoff = Date.now() - days * 86400000;
    return d >= cutoff;
  }

  async resolveRule(rule: any): Promise<Track[]> {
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
          if (Number.isFinite(d))
            items = await this.fetchTracks({
              "year>=": String(d),
              "year<=": String(d + 9),
            });
          break;
        }
        case "playlist":
          items = await this.fetchPlaylistTracks(rule.value);
          break;
        case "album":
        case "track":
        case "year":
        case "yearRange":
        case "bitrate":
        case "format":
        case "rating":
        case "playCount":
        case "favorites":
        case "recentlyAdded":
        case "recentlyPlayed":
          items = await this.fetchTracks({});
          break;
        case "all":
          items = await this.fetchTracks({});
          break;
      }
    } catch (e) {
      console.warn(
        `[plex] rule ${rule.type}:${rule.value} failed:`,
        (e as Error).message,
      );
    }

    let tracks = items.map((it) => this.toTrack(it));

    switch (rule.type) {
      case "album":
        tracks = tracks.filter((t) => {
          const v = String(rule.value ?? "").trim();
          if (!v || v === "*") return true;
          return t.album.toLowerCase().includes(v.toLowerCase());
        });
        break;
      case "track":
        tracks = tracks.filter((t) => {
          const v = String(rule.value ?? "").trim();
          if (!v || v === "*") return true;
          return t.title.toLowerCase().includes(v.toLowerCase()) || t.id === v;
        });
        break;
      case "year":
        tracks = tracks.filter(
          (t) => String(t.year) === String(rule.value).trim(),
        );
        break;
      case "yearRange":
        tracks = tracks.filter((t) => this.inRange(t.year, rule));
        break;
      case "bitrate":
        tracks = tracks.filter((t) => this.inRange(t.bitrate, rule));
        break;
      case "format":
        tracks = tracks.filter((t) => {
          const v = String(rule.value ?? "")
            .trim()
            .toLowerCase();
          if (!v || v === "*") return true;
          return String(t.format ?? "")
            .toLowerCase()
            .includes(v);
        });
        break;
      case "rating":
        tracks = tracks.filter((t) => this.inRange(t.rating ?? 0, rule));
        break;
      case "playCount":
        tracks = tracks.filter((t) => this.inRange(t.playCount, rule));
        break;
      case "favorites":
        tracks = tracks.filter((t) => {
          const v = String(rule.value ?? "")
            .trim()
            .toLowerCase();
          if (v === "false" || v === "0" || rule.op === "not")
            return !t.favorite;
          return !!t.favorite;
        });
        break;
      case "recentlyAdded": {
        const days =
          rule.days ?? (Number(rule.value) > 0 ? Number(rule.value) : 30);
        tracks = tracks.filter((t) => this.withinDays(t.addedAt, days));
        break;
      }
      case "recentlyPlayed": {
        const days =
          rule.days ?? (Number(rule.value) > 0 ? Number(rule.value) : 30);
        tracks = tracks.filter((t) => this.withinDays(t.lastPlayedAt, days));
        break;
      }
    }

    for (const t of tracks) t.weight = w;
    return tracks;
  }

  async resolvePool(rules: StationRules): Promise<Track[]> {
    const { resolvePoolForConnector } =
      await import("../stations/ruleResolver.js");
    return resolvePoolForConnector(this as any, rules);
  }

  streamUrl(track: Track): string {
    return track.playUrl;
  }
}

export function createPlexConnector(conn: Connection): Connector {
  return new PlexConnector(conn);
}
