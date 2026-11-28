import type {
  Connection,
  Connector,
  Genre,
  LibraryMeta,
  PlaylistRef,
  Track,
  StationRules,
} from "./types.js";
import { newId } from "../config.js";

export interface SubsonicAuth {
  username: string;
  password: string;
}

function hex(s: string): string {
  return Buffer.from(s, "utf8").toString("hex");
}

export class SubsonicConnector implements Connector {
  readonly type = "subsonic" as const;
  private conn: Connection;

  constructor(conn: Connection) {
    this.conn = conn;
  }

  private auth(): SubsonicAuth {
    const a = this.conn.auth;
    if (!a.username || !a.password)
      throw new Error("subsonic connection missing username/password");
    return { username: a.username, password: a.password };
  }

  private baseUrl(): string {
    return this.conn.baseUrl.replace(/\/+$/, "");
  }

  private params(extra: Record<string, string | number> = {}): URLSearchParams {
    const { username, password } = this.auth();
    const p = new URLSearchParams();
    p.set("u", username);
    // Subsonic spec: password may be sent hex-encoded with an "enc:" prefix.
    // Sending raw hex without the prefix makes servers treat it as plaintext.
    p.set("p", "enc:" + hex(password)); // hex-encoded password (subsonic spec)
    p.set("v", "1.16.1");
    p.set("c", "ownfm");
    p.set("f", "json");
    for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
    return p;
  }

  private async request(
    endpoint: string,
    extra: Record<string, string | number> = {},
  ): Promise<any> {
    const url = `${this.baseUrl()}/rest/${endpoint}?${this.params(extra).toString()}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`subsonic ${endpoint} http ${res.status}`);
    const json = await res.json();
    const sr = json?.["subsonic-response"];
    if (!sr) throw new Error(`subsonic ${endpoint}: no subsonic-response`);
    if (sr.status !== "ok") {
      const err = sr.error?.message ?? sr.error?.code ?? "unknown";
      throw new Error(`subsonic ${endpoint}: ${err}`);
    }
    return sr;
  }

  async test(): Promise<{
    ok: boolean;
    serverVersion?: string;
    error?: string;
  }> {
    try {
      const sr = await this.request("ping");
      return { ok: true, serverVersion: sr.version };
    } catch (e) {
      return {
        ok: false,
        error: `${(e as Error).message} (url: ${this.baseUrl()})`,
      };
    }
  }

  async getLibraryMeta(): Promise<LibraryMeta> {
    const genresSr = await this.request("getGenres");
    const genres: Genre[] = (genresSr.genres?.genre ?? []).map((g: any) => ({
      name: g.value ?? g.name,
      albumCount: Number(g.albumCount ?? 0),
      songCount: Number(g.songCount ?? 0),
    }));

    // decades: sample albums by year
    const decadesSet = new Set<number>();
    try {
      const albumsSr = await this.request("getAlbumList2", {
        type: "alphabeticalByName",
        size: 500,
        offset: 0,
      });
      for (const a of albumsSr.albumList2?.album ?? []) {
        const y = Number(a.year);
        if (Number.isFinite(y) && y > 1900)
          decadesSet.add(Math.floor(y / 10) * 10);
      }
    } catch {
      // optional
    }
    const decades = [...decadesSet].sort((a, b) => a - b);

    // playlists
    let playlists: PlaylistRef[] = [];
    try {
      const plSr = await this.request("getPlaylists");
      playlists = (plSr.playlists?.playlist ?? []).map((p: any) => ({
        id: String(p.id),
        name: p.name,
        trackCount: Number(p.songCount ?? 0),
      }));
    } catch {
      // optional
    }

    return { genres, decades, playlists };
  }

  private async fetchGenre(genre: string, count = 500): Promise<any[]> {
    const sr = await this.request("getSongsByGenre", {
      genre,
      count,
      offset: 0,
    });
    return (sr.songsByGenre?.song ?? []) as any[];
  }
  private async fetchAlbumSongs(albumId: string): Promise<any[]> {
    try {
      const sr = await this.request("getAlbum", { id: albumId });
      return (sr.album?.song ?? []) as any[];
    } catch {
      return [];
    }
  }
  private async fetchPlaylistSongs(playlistId: string): Promise<any[]> {
    const sr = await this.request("getPlaylist", { id: playlistId });
    return (sr.playlist?.entry ?? []) as any[];
  }
  private async fetchByYearRange(
    fromYear: number,
    toYear: number,
  ): Promise<any[]> {
    const sr = await this.request("getAlbumList2", {
      type: "byYear",
      size: 200,
      offset: 0,
      fromYear,
      toYear,
    });
    const albums = sr.albumList2?.album ?? [];
    const tracks: any[] = [];
    for (const a of albums.slice(0, 40)) {
      try {
        tracks.push(...(await this.fetchAlbumSongs(String(a.id))));
      } catch {
        // skip
      }
    }
    return tracks;
  }
  private async fetchAll(): Promise<any[]> {
    const sr = await this.request("getRandomSongs", { size: 500 });
    return (sr.randomSongs?.song ?? []) as any[];
  }
  private async fetchByArtist(artist: string): Promise<any[]> {
    const sr = await this.request("search3", {
      query: artist,
      artistCount: 0,
      albumCount: 0,
      songCount: 500,
    });
    const songs = (sr.searchResult3?.song ?? []) as any[];
    return songs.filter(
      (s) => String(s.artist).toLowerCase() === artist.toLowerCase(),
    );
  }

  private toTrack(s: any): Track {
    return {
      connId: this.conn.id,
      id: String(s.id),
      key: `${this.conn.id}:${s.id}`,
      artist: s.artist ?? "Unknown Artist",
      album: s.album ?? "Unknown Album",
      title: s.title ?? "Unknown Title",
      genre: s.genre ?? "",
      year: s.year != null ? Number(s.year) : null,
      durationSec: Number(s.duration ?? 0),
      coverUrl: s.coverArt
        ? `${this.baseUrl()}/rest/getCoverArt?id=${s.coverArt}&${this.params().toString()}`
        : null,
      playUrl: `${this.baseUrl()}/rest/stream?id=${s.id}&${this.params().toString()}`,
      playCount: Number(s.playCount ?? 0),
      rating:
        s.userRating != null
          ? Number(s.userRating)
          : s.rating != null
            ? Number(s.rating)
            : null,
      bitrate:
        s.bitRate != null
          ? Number(s.bitRate)
          : s.bitrate != null
            ? Number(s.bitrate)
            : null,
      format: s.suffix ?? s.format ?? null,
      favorite:
        s.starred === true ||
        s.starred === "true" ||
        s.favorite === true ||
        s.starred === 1,
      addedAt: s.created ?? s.added ?? s.createdAt ?? null,
      lastPlayedAt: s.played ?? s.lastPlayed ?? s.playedAt ?? null,
      weight: 0,
    };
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
    let raw: any[] = [];
    try {
      switch (rule.type) {
        case "genre":
          raw = await this.fetchGenre(rule.value);
          break;
        case "artist":
          raw = await this.fetchByArtist(rule.value);
          break;
        case "album":
          try {
            raw = await this.fetchAlbumSongs(rule.value);
          } catch {
            raw = [];
          }
          if (raw.length === 0) raw = await this.fetchAll();
          break;
        case "decade": {
          const d = Number(rule.value);
          if (Number.isFinite(d)) raw = await this.fetchByYearRange(d, d + 9);
          break;
        }
        case "year":
        case "yearRange":
        case "bitrate":
        case "format":
        case "rating":
        case "playCount":
        case "favorites":
        case "recentlyAdded":
        case "recentlyPlayed":
        case "track":
          raw = await this.fetchAll();
          break;
        case "playlist":
          raw = await this.fetchPlaylistSongs(rule.value);
          break;
        case "all":
          raw = await this.fetchAll();
          break;
      }
    } catch (e) {
      console.warn(
        `[subsonic] rule ${rule.type}:${rule.value} failed:`,
        (e as Error).message,
      );
    }

    let tracks = raw.map((s) => this.toTrack(s));

    // track-level filters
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
    // track.playUrl already built; keep for interface
    return (
      track.playUrl ||
      `${this.baseUrl()}/rest/stream?id=${track.id}&${this.params().toString()}`
    );
  }
}

export function createSubsonicConnector(conn: Connection): Connector {
  return new SubsonicConnector(conn);
}
