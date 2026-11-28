import type {
  Connection,
  Connector,
  Genre,
  LibraryMeta,
  PlaylistRef,
  Track,
  StationRules,
} from "./types.js";

export class JellyfinConnector implements Connector {
  readonly type = "jellyfin" as const;
  private conn: Connection;
  private userId: string | null = null;

  constructor(conn: Connection) {
    this.conn = conn;
  }

  private baseUrl(): string {
    return this.conn.baseUrl.replace(/\/+$/, "");
  }
  private async ensureAuth(): Promise<string> {
    if (this.conn.auth.token) {
      if (!this.userId) {
        try {
          const me = await this.request("/Users/Me");
          this.userId = me.Id;
        } catch {}
      }
      return this.conn.auth.token;
    }
    if (this.conn.auth.username && this.conn.auth.password) {
      const res = await fetch(this.baseUrl() + "/Users/AuthenticateByName", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Username: this.conn.auth.username,
          Pw: this.conn.auth.password,
        }),
      });
      if (!res.ok) throw new Error(`jellyfin auth failed: ${res.status}`);
      const data = await res.json();
      this.conn.auth = {
        ...this.conn.auth,
        token: data.AccessToken,
        userId: data.User?.Id,
      };
      this.userId = data.User?.Id ?? null;
      return data.AccessToken;
    }
    throw new Error("jellyfin connection missing credentials");
  }

  private token(): string {
    return this.conn.auth.token ?? this.conn.auth.password ?? "";
  }
  private headers(): Record<string, string> {
    return { "X-Emby-Token": this.token(), "Content-Type": "application/json" };
  }
  private async request(path: string): Promise<any> {
    const t = await this.ensureAuth();
    const res = await fetch(this.baseUrl() + path, {
      headers: { "X-Emby-Token": t, "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`jellyfin ${path} http ${res.status}`);
    return res.json();
  }
  private async getUserId(): Promise<string> {
    await this.ensureAuth();
    if (this.userId) return this.userId;
    const me = await this.request("/Users/Me");
    this.userId = me.Id;
    this.conn.auth = { ...this.conn.auth, userId: this.userId! };
    return this.userId!;
  }

  async test(): Promise<{
    ok: boolean;
    serverVersion?: string;
    error?: string;
  }> {
    try {
      const info = await this.request("/System/Info");
      return { ok: true, serverVersion: info.Version };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  async getLibraryMeta(): Promise<LibraryMeta> {
    await this.ensureAuth();
    const userId = await this.getUserId();
    // genres
    const gRes = await this.request(`/Genres?userId=${userId}&Recursive=true`);
    const genres: Genre[] = (gRes.Items ?? []).map((g: any) => ({
      name: g.Name,
      albumCount: 0,
      songCount: g.ChildCount ?? 0,
    }));
    // decades from items
    const decadesSet = new Set<number>();
    try {
      const items = await this.request(
        `/Items?userId=${userId}&IncludeItemTypes=Audio&Recursive=true&Fields=ProductionYear&Limit=500`,
      );
      for (const it of items.Items ?? []) {
        const y = Number(it.ProductionYear);
        if (Number.isFinite(y) && y > 1900)
          decadesSet.add(Math.floor(y / 10) * 10);
      }
    } catch {}
    const decades = [...decadesSet].sort((a, b) => a - b);
    // playlists
    let playlists: PlaylistRef[] = [];
    try {
      const pRes = await this.request(
        `/Items?userId=${userId}&IncludeItemTypes=Playlist&Recursive=true`,
      );
      playlists = (pRes.Items ?? []).map((p: any) => ({
        id: String(p.Id),
        name: p.Name,
        trackCount: p.ChildCount ?? 0,
      }));
    } catch {}
    return { genres, decades, playlists };
  }

  private async fetchItems(
    params: Record<string, string | number>,
  ): Promise<any[]> {
    const userId = await this.getUserId();
    const qs = new URLSearchParams({
      userId,
      IncludeItemTypes: "Audio",
      Recursive: "true",
      Fields: "Genres,ProductionYear,Album,Artists",
      ...Object.fromEntries(
        Object.entries(params).map(([k, v]) => [k, String(v)]),
      ),
    });
    const res = await this.request(`/Items?${qs.toString()}`);
    return res.Items ?? [];
  }

  private toTrack(it: any): Track {
    const userData = it.UserData ?? {};
    return {
      connId: this.conn.id,
      id: String(it.Id),
      key: `${this.conn.id}:${it.Id}`,
      artist: it.Artists?.[0] ?? it.AlbumArtist ?? "Unknown Artist",
      album: it.Album ?? "Unknown Album",
      title: it.Name ?? "Unknown Title",
      genre: it.Genres?.[0] ?? "",
      year: it.ProductionYear != null ? Number(it.ProductionYear) : null,
      durationSec: it.RunTimeTicks
        ? Math.round(it.RunTimeTicks / 10_000_000)
        : 0,
      coverUrl: it.ImageTags?.Primary
        ? `${this.baseUrl()}/Items/${it.Id}/Images/Primary?maxHeight=300&api_key=${this.token()}`
        : null,
      playUrl: `${this.baseUrl()}/Audio/${it.Id}/stream?static=true&api_key=${this.token()}`,
      playCount: Number(userData.PlayCount ?? it.PlayCount ?? 0),
      rating:
        it.CommunityRating != null
          ? Number(it.CommunityRating)
          : it.UserData?.Rating != null
            ? Number(it.UserData.Rating)
            : null,
      bitrate:
        it.MediaSources?.[0]?.Bitrate != null
          ? Number(it.MediaSources[0].Bitrate)
          : it.Bitrate != null
            ? Number(it.Bitrate)
            : null,
      format: it.MediaSources?.[0]?.Container ?? it.Container ?? null,
      favorite: !!userData.IsFavorite,
      addedAt: it.DateCreated ?? null,
      lastPlayedAt: userData.LastPlayedDate ?? null,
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
    await this.ensureAuth();
    const w = rule.weight > 0 ? rule.weight : 1;
    let items: any[] = [];
    try {
      switch (rule.type) {
        case "genre":
          items = await this.fetchItems({ Genres: rule.value, Limit: 500 });
          break;
        case "artist":
          items = await this.fetchItems({ Artists: rule.value, Limit: 500 });
          break;
        case "decade": {
          const d = Number(rule.value);
          if (Number.isFinite(d))
            items = await this.fetchItems({
              MinYear: d,
              MaxYear: d + 9,
              Limit: 500,
            });
          break;
        }
        case "playlist": {
          const pl = await this.request(
            `/Playlists/${rule.value}/Items?userId=${await this.getUserId()}`,
          );
          items = pl.Items ?? [];
          break;
        }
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
          items = await this.fetchItems({ Limit: 500 });
          break;
        case "all":
          items = await this.fetchItems({ Limit: 500 });
          break;
      }
    } catch (e) {
      console.warn(
        `[jellyfin] rule ${rule.type}:${rule.value} failed:`,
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

export function createJellyfinConnector(conn: Connection): Connector {
  return new JellyfinConnector(conn);
}
