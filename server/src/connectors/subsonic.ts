import type { Connection, Connector, Genre, LibraryMeta, PlaylistRef, Track, StationRules } from "./types.js";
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
    if (!a.username || !a.password) throw new Error("subsonic connection missing username/password");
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

  private async request(endpoint: string, extra: Record<string, string | number> = {}): Promise<any> {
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

  async test(): Promise<{ ok: boolean; serverVersion?: string; error?: string }> {
    try {
      const sr = await this.request("ping");
      return { ok: true, serverVersion: sr.version };
    } catch (e) {
      return { ok: false, error: `${(e as Error).message} (url: ${this.baseUrl()})` };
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
      const albumsSr = await this.request("getAlbumList2", { type: "alphabeticalByName", size: 500, offset: 0 });
      for (const a of albumsSr.albumList2?.album ?? []) {
        const y = Number(a.year);
        if (Number.isFinite(y) && y > 1900) decadesSet.add(Math.floor(y / 10) * 10);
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

  async resolvePool(rules: StationRules): Promise<Track[]> {
    const pool = new Map<string, { track: Track; weight: number }>();

    const add = (t: Track, w: number) => {
      const existing = pool.get(t.key);
      if (existing) existing.weight += w;
      else pool.set(t.key, { track: t, weight: w });
    };

    const fetchGenre = async (genre: string, count = 500) => {
      const sr = await this.request("getSongsByGenre", { genre, count, offset: 0 });
      return (sr.songsByGenre?.song ?? []) as any[];
    };
    const fetchAlbumSongs = async (albumId: string) => {
      const sr = await this.request("getAlbum", { id: albumId });
      return (sr.album?.song ?? []) as any[];
    };
    const fetchPlaylistSongs = async (playlistId: string) => {
      const sr = await this.request("getPlaylist", { id: playlistId });
      return (sr.playlist?.entry ?? []) as any[];
    };
    const fetchByYearRange = async (fromYear: number, toYear: number) => {
      const sr = await this.request("getAlbumList2", {
        type: "byYear", size: 200, offset: 0, fromYear, toYear,
      });
      const albums = sr.albumList2?.album ?? [];
      const tracks: any[] = [];
      for (const a of albums.slice(0, 40)) {
        try {
          tracks.push(...(await fetchAlbumSongs(String(a.id))));
        } catch {
          // skip
        }
      }
      return tracks;
    };
    const fetchAll = async () => {
      const sr = await this.request("getRandomSongs", { size: 500 });
      return (sr.randomSongs?.song ?? []) as any[];
    };
    const fetchByArtist = async (artist: string) => {
      const sr = await this.request("search3", { query: artist, artistCount: 0, albumCount: 0, songCount: 500 });
      const songs = (sr.searchResult3?.song ?? []) as any[];
      return songs.filter((s) => String(s.artist).toLowerCase() === artist.toLowerCase());
    };

    const toTrack = (s: any): Track => ({
      connId: this.conn.id,
      id: String(s.id),
      key: `${this.conn.id}:${s.id}`,
      artist: s.artist ?? "Unknown Artist",
      album: s.album ?? "Unknown Album",
      title: s.title ?? "Unknown Title",
      genre: s.genre ?? "",
      year: s.year != null ? Number(s.year) : null,
      durationSec: Number(s.duration ?? 0),
      coverUrl: s.coverArt ? `${this.baseUrl()}/rest/getCoverArt?id=${s.coverArt}&${this.params().toString()}` : null,
      playUrl: this.streamUrl({ id: String(s.id) } as Track),
      playCount: Number(s.playCount ?? 0),
      rating: s.userRating != null ? Number(s.userRating) : null,
    });

    // Note: toTrack needs playUrl after; fix below by setting after construction. We'll set playUrl here using id.
    const fixPlayUrl = (t: Track) => {
      t.playUrl = `${this.baseUrl()}/rest/stream?id=${t.id}&${this.params().toString()}`;
      return t;
    };

    for (const rule of rules.include) {
      const w = rule.weight > 0 ? rule.weight : 1;
      let raw: any[] = [];
      try {
        switch (rule.type) {
          case "genre":
            raw = await fetchGenre(rule.value);
            break;
          case "artist":
            raw = await fetchByArtist(rule.value);
            break;
          case "decade": {
            const d = Number(rule.value);
            if (Number.isFinite(d)) raw = await fetchByYearRange(d, d + 9);
            break;
          }
          case "playlist":
            raw = await fetchPlaylistSongs(rule.value);
            break;
          case "all":
            raw = await fetchAll();
            break;
        }
      } catch (e) {
        // a failing rule shouldn't kill the whole pool; record via console
        console.warn(`[subsonic] rule ${rule.type}:${rule.value} failed:`, (e as Error).message);
      }
      for (const s of raw) {
        const t = fixPlayUrl(toTrack(s));
        add(t, w);
      }
    }

    // excludes
    const excludedKeys = new Set<string>();
    for (const rule of rules.exclude) {
      let raw: any[] = [];
      try {
        switch (rule.type) {
          case "genre":
            raw = await fetchGenre(rule.value);
            break;
          case "artist":
            raw = await fetchByArtist(rule.value);
            break;
          case "decade": {
            const d = Number(rule.value);
            if (Number.isFinite(d)) raw = await fetchByYearRange(d, d + 9);
            break;
          }
          case "playlist":
            raw = await fetchPlaylistSongs(rule.value);
            break;
          case "all":
            raw = await fetchAll();
            break;
        }
      } catch {
        // ignore
      }
      for (const s of raw) excludedKeys.add(`${this.conn.id}:${s.id}`);
    }
    for (const k of excludedKeys) pool.delete(k);

    return [...pool.values()].map((v) => {
      v.track.weight = (v.track.weight ?? 0) + v.weight;
      return v.track;
    });
  }

  streamUrl(track: Track): string {
    // track.playUrl already built; keep for interface
    return track.playUrl || `${this.baseUrl()}/rest/stream?id=${track.id}&${this.params().toString()}`;
  }
}

export function createSubsonicConnector(conn: Connection): Connector {
  return new SubsonicConnector(conn);
}
