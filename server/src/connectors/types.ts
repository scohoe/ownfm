// Shared cross-platform contract types for OwnFM.
// Keep in sync with the Kotlin side (android/) — see docs/schema.md.

export type ConnectionType = "subsonic" | "jellyfin" | "plex" | "emby";

export interface ConnectionAuth {
  // subsonic
  username?: string;
  password?: string;
  // token-style (subsonic token auth / jellyfin api key / plex token)
  token?: string;
  // plex
  plexToken?: string;
  // jellyfin
  userId?: string;
}

export interface Connection {
  id: string;
  type: ConnectionType;
  name: string;
  baseUrl: string;
  auth: ConnectionAuth;
  libraryIds: string[];
  lastSync: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Track {
  connId: string;
  id: string;            // server-side track id
  key: string;           // `${connId}:${id}` unique key used by scheduler
  artist: string;
  album: string;
  title: string;
  genre: string;
  year: number | null;
  durationSec: number;
  coverUrl: string | null;
  playUrl: string;       // direct stream URL (may be proxied later)
  playCount: number;
  rating: number | null;
  weight?: number;       // selection weight (station rules), default 1
}

export interface Genre {
  name: string;
  albumCount: number;
  songCount: number;
}

export interface PlaylistRef {
  id: string;
  name: string;
  trackCount: number;
}

export interface LibraryMeta {
  genres: Genre[];
  decades: number[];     // e.g. [1970, 1980, ...]
  playlists: PlaylistRef[];
}

export type RuleType = "genre" | "artist" | "decade" | "playlist" | "all";

export interface RuleSpec {
  type: RuleType;
  value: string;         // genre name / artist name / decade like "1980" / playlist id / "*" for all
  weight: number;        // selection weight, >= 0.1
}

export interface StationRules {
  include: RuleSpec[];
  exclude: RuleSpec[];
  artistSeparation: number;   // how many recent picks must not share an artist
  noRepeatHours: number;      // hours a track won't repeat
  crossfadeSec: number;
  // reserved for later milestones (idents, dayparting) — optional, off by default
  dayparting?: { hours: number[]; overrides: Partial<StationRules> }[];
  introIdents?: string[];
}

export type StationMode = "broadcast" | "personal" | "both";

export interface Station {
  id: string;
  name: string;
  mode: StationMode;
  description: string;
  artwork: string | null;
  rules: StationRules;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Connector {
  type: ConnectionType;
  test(): Promise<{ ok: boolean; serverVersion?: string; error?: string }>;
  getLibraryMeta(): Promise<LibraryMeta>;
  resolvePool(rules: StationRules): Promise<Track[]>;
  streamUrl(track: Track): string;
}
