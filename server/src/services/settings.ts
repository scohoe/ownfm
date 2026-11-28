import type { Db } from "../db.js";

export interface StreamQualitySettings {
  bitrateKbps: number;
  sampleRate: number;
  channels: 1 | 2;
  format: "mp3";
  /** Optional public base URL for tune-in links (e.g. https://radio.example.com:8000). Empty = use server default. */
  tuneInBaseUrl: string;
}

export interface PlayerSettings {
  autoplayBroadcast: boolean;
  defaultVolume: number;
  showStreamUrl: boolean;
  theme: "radio" | "neon" | "dawn" | "light" | "dark" | "system";
  // public player page aspects
  showAlbumArt: boolean;
  showHistory: boolean;
  showTuneInLink: boolean;
  showTrackProgress: boolean;
  showVolumeControls: boolean;
  layout: "horizontal" | "vertical";
  showStationDescription: boolean;
  showPoolTracks: boolean;
  showSearchLinks: boolean;
  // player page presentation
  albumArtAsBackground: boolean;
  backgroundBlurPx: number;
  backgroundOverlay: number;
  fadeTransition: boolean;
  fadeDurationMs: number;
  showSettingsButton: boolean;
  tunerMotion: "animate" | "mouse" | "off";
}

export interface AppSettings {
  stream: StreamQualitySettings;
  player: PlayerSettings;
}

const DEFAULTS: AppSettings = {
  stream: {
    bitrateKbps: 192,
    sampleRate: 44100,
    channels: 2,
    format: "mp3",
    tuneInBaseUrl: "",
  },
  player: {
    autoplayBroadcast: true,
    defaultVolume: 1,
    showStreamUrl: true,
    theme: "radio",
    showAlbumArt: true,
    showHistory: true,
    showTuneInLink: true,
    showTrackProgress: true,
    showVolumeControls: true,
    layout: "horizontal",
    showStationDescription: true,
    showPoolTracks: true,
    showSearchLinks: true,
    albumArtAsBackground: true,
    backgroundBlurPx: 24,
    backgroundOverlay: 0.55,
    fadeTransition: true,
    fadeDurationMs: 600,
    showSettingsButton: true,
    tunerMotion: "animate",
  },
};

export class SettingsService {
  constructor(private db: Db) {}

  get<K extends keyof AppSettings>(key: K): AppSettings[K] {
    const row = this.db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(key) as { value: string } | undefined;
    if (!row) return DEFAULTS[key];
    try {
      return { ...DEFAULTS[key], ...JSON.parse(row.value) } as AppSettings[K];
    } catch {
      return DEFAULTS[key];
    }
  }

  getAll(): AppSettings {
    return {
      stream: this.get("stream"),
      player: this.get("player"),
    };
  }

  set<K extends keyof AppSettings>(
    key: K,
    value: Partial<AppSettings[K]>,
  ): AppSettings[K] {
    const now = new Date().toISOString();
    const next = { ...this.get(key), ...value } as AppSettings[K];
    this.db
      .prepare(
        "INSERT OR REPLACE INTO settings (key,value,updated_at) VALUES (?,?,?)",
      )
      .run(key, JSON.stringify(next), now);
    return next;
  }

  setAll(patch: Partial<AppSettings>): AppSettings {
    if (patch.stream) this.set("stream", patch.stream);
    if (patch.player) this.set("player", patch.player);
    return this.getAll();
  }

  reset(): AppSettings {
    this.db.prepare("DELETE FROM settings").run();
    return this.getAll();
  }
}
