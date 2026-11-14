import type { StationRules } from "../connectors/types.js";

export interface StationPreset {
  id: string;
  name: string;
  description: string;
  rules: StationRules;
}

export const STATION_PRESETS: StationPreset[] = [
  {
    id: "all-music",
    name: "All Music",
    description: "Everything in your library.",
    rules: {
      include: [{ type: "all", value: "*", weight: 1 }],
      exclude: [],
      artistSeparation: 3,
      noRepeatHours: 6,
      crossfadeSec: 2,
      groupCombine: "or",
    },
  },
  {
    id: "rock-90s",
    name: "90s Rock",
    description: "Rock tracks from the 1990s.",
    rules: {
      include: [
        { type: "genre", value: "Rock", weight: 1 },
        { type: "yearRange", value: "1990-1999", weight: 1, min: 1990, max: 1999 },
      ],
      exclude: [],
      groupCombine: "and",
      artistSeparation: 3,
      noRepeatHours: 4,
      crossfadeSec: 2,
    },
  },
  {
    id: "chill-jazz",
    name: "Chill Jazz",
    description: "Jazz with a relaxed feel.",
    rules: {
      include: [{ type: "genre", value: "Jazz", weight: 1 }],
      exclude: [],
      artistSeparation: 2,
      noRepeatHours: 3,
      crossfadeSec: 3,
      groupCombine: "or",
    },
  },
  {
    id: "favorites",
    name: "Favorites",
    description: "Your starred/favorite tracks.",
    rules: {
      include: [{ type: "favorites", value: "*", weight: 1 }],
      exclude: [],
      artistSeparation: 2,
      noRepeatHours: 2,
      crossfadeSec: 2,
      groupCombine: "or",
    },
  },
  {
    id: "recently-added",
    name: "Recently Added",
    description: "Tracks added in the last 30 days.",
    rules: {
      include: [{ type: "recentlyAdded", value: "30", days: 30, weight: 1 }],
      exclude: [],
      artistSeparation: 1,
      noRepeatHours: 1,
      crossfadeSec: 2,
      groupCombine: "or",
    },
  },
  {
    id: "high-bitrate",
    name: "High Bitrate",
    description: "Tracks with bitrate >= 256 kbps.",
    rules: {
      include: [{ type: "bitrate", value: "256", min: 256, weight: 1 }],
      exclude: [],
      artistSeparation: 3,
      noRepeatHours: 4,
      crossfadeSec: 2,
      groupCombine: "or",
    },
  },
];

export function getPreset(id: string): StationPreset | undefined {
  return STATION_PRESETS.find((p) => p.id === id);
}