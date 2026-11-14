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
  // extended metadata for rule filtering
  bitrate?: number | null;
  format?: string | null;
  favorite?: boolean;
  addedAt?: string | null;
  lastPlayedAt?: string | null;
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

export type RuleType =
  | "genre" | "artist" | "album" | "track"
  | "decade" | "year" | "yearRange"
  | "playlist" | "all"
  | "bitrate" | "format"
  | "rating" | "playCount"
  | "favorites" | "recentlyAdded" | "recentlyPlayed";

export interface RuleSpec {
  type: RuleType;
  value: string;         // genre name / artist name / decade like "1980" / playlist id / "*" for all
  weight: number;        // selection weight, >= 0.1
  // optional filter bounds / params (for range-style rules)
  min?: number | null;
  max?: number | null;
  op?: "eq" | "gte" | "lte" | "gt" | "lt" | "between" | "contains";
  limit?: number;        // per-rule track cap
  cap?: number;          // alias for limit
  days?: number;         // recency window in days
}

export interface RuleGroup {
  id?: string;
  mode: "and" | "or";    // how rules in this group combine
  rules: RuleSpec[];
  weight?: number;       // group weight multiplier
  limit?: number;        // group track cap
  cap?: number;           // alias for limit
}

export interface StationRules {
  // legacy flat include list (treated as one OR group when `groups` is empty)
  include: RuleSpec[];
  exclude: RuleSpec[];
  // optional grouped rules (AND/OR). When present and non-empty, used instead of `include`.
  groups?: RuleGroup[];
  // how top-level groups (or flat include rules) combine: "or" (union, default) or "and" (intersection)
  groupCombine?: "and" | "or";
  includeMode?: "and" | "or"; // alias for groupCombine
  combine?: "and" | "or";     // alias for groupCombine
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
  resolveRule?(rule: RuleSpec): Promise<Track[]>;
  streamUrl(track: Track): string;
}
