import type { StationRules } from "../connectors/types.js";

export interface StationPreset {
  id: string;
  name: string;
  description: string;
  category?: string;
  rules: StationRules;
}

const R = (
  o: Partial<StationRules> & {
    include: StationRules["include"];
    exclude?: StationRules["exclude"];
  },
) => ({
  include: o.include,
  exclude: o.exclude ?? [],
  groupCombine: o.groupCombine ?? "or",
  includeMode: o.includeMode ?? o.groupCombine ?? "or",
  combine: o.combine ?? o.groupCombine ?? "or",
  artistSeparation: o.artistSeparation ?? 3,
  noRepeatHours: o.noRepeatHours ?? 4,
  crossfadeSec: o.crossfadeSec ?? 2,
  ...(o.groups ? { groups: o.groups } : {}),
});

export const STATION_PRESETS: StationPreset[] = [
  // ---- Essentials ----
  {
    id: "all-music",
    name: "All Music",
    description: "Everything in your library.",
    category: "Essentials",
    rules: R({
      include: [{ type: "all", value: "*", weight: 1 }],
      noRepeatHours: 6,
    }),
  },
  {
    id: "favorites",
    name: "Favorites",
    description: "Your starred/favorite tracks.",
    category: "Essentials",
    rules: R({
      include: [{ type: "favorites", value: "*", weight: 1 }],
      noRepeatHours: 2,
      artistSeparation: 2,
    }),
  },
  {
    id: "recently-added",
    name: "Recently Added",
    description: "Tracks added in the last 30 days.",
    category: "Essentials",
    rules: R({
      include: [{ type: "recentlyAdded", value: "30", days: 30, weight: 1 }],
      noRepeatHours: 1,
      artistSeparation: 1,
    }),
  },
  {
    id: "recently-played",
    name: "Recently Played",
    description: "Tracks you've played recently.",
    category: "Essentials",
    rules: R({
      include: [{ type: "recentlyPlayed", value: "30", days: 30, weight: 1 }],
      noRepeatHours: 1,
      artistSeparation: 1,
    }),
  },
  {
    id: "high-bitrate",
    name: "High Quality",
    description: "Tracks with bitrate >= 256 kbps.",
    category: "Essentials",
    rules: R({
      include: [{ type: "bitrate", value: "256", min: 256, weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "deep-cuts",
    name: "Deep Cuts",
    description: "Tracks you rarely play (low play count).",
    category: "Essentials",
    rules: R({
      include: [{ type: "playCount", value: "0-5", min: 0, max: 5, weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "most-played",
    name: "Most Played",
    description: "Your most-played tracks.",
    category: "Essentials",
    rules: R({
      include: [{ type: "playCount", value: "20", min: 20, weight: 1 }],
      noRepeatHours: 4,
    }),
  },

  // ---- Rock ----
  {
    id: "classic-rock",
    name: "Classic Rock",
    description: "Rock from the 60s–80s.",
    category: "Rock",
    rules: R({
      include: [
        { type: "genre", value: "Rock", weight: 1 },
        {
          type: "yearRange",
          value: "1960-1989",
          min: 1960,
          max: 1989,
          weight: 1,
        },
      ],
      groupCombine: "and",
      noRepeatHours: 4,
    }),
  },
  {
    id: "alt-rock",
    name: "Alternative Rock",
    description: "Alternative / indie rock.",
    category: "Rock",
    rules: R({
      include: [{ type: "genre", value: "Alternative", weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "modern-rock",
    name: "Modern Rock",
    description: "Rock from 2000 onward.",
    category: "Rock",
    rules: R({
      include: [
        { type: "genre", value: "Rock", weight: 1 },
        {
          type: "yearRange",
          value: "2000-2030",
          min: 2000,
          max: 2030,
          weight: 1,
        },
      ],
      groupCombine: "and",
      noRepeatHours: 4,
    }),
  },
  {
    id: "90s-rock",
    name: "90s Rock",
    description: "Rock tracks from the 1990s.",
    category: "Rock",
    rules: R({
      include: [
        { type: "genre", value: "Rock", weight: 1 },
        {
          type: "yearRange",
          value: "1990-1999",
          min: 1990,
          max: 1999,
          weight: 1,
        },
      ],
      groupCombine: "and",
      noRepeatHours: 4,
    }),
  },
  {
    id: "metal",
    name: "Metal",
    description: "Heavy metal and hard rock.",
    category: "Rock",
    rules: R({
      include: [{ type: "genre", value: "Metal", weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "punk",
    name: "Punk",
    description: "Punk rock.",
    category: "Rock",
    rules: R({
      include: [{ type: "genre", value: "Punk", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "grunge",
    name: "Grunge",
    description: "90s grunge and alt-rock.",
    category: "Rock",
    rules: R({
      include: [{ type: "genre", value: "Grunge", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "indie",
    name: "Indie",
    description: "Indie and alternative.",
    category: "Rock",
    rules: R({
      include: [{ type: "genre", value: "Indie", weight: 1 }],
      noRepeatHours: 4,
    }),
  },

  // ---- Pop ----
  {
    id: "pop-mix",
    name: "Pop Mix",
    description: "A mix of pop hits.",
    category: "Pop",
    rules: R({
      include: [{ type: "genre", value: "Pop", weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "top-40",
    name: "Top 40",
    description: "Recent popular tracks.",
    category: "Pop",
    rules: R({
      include: [{ type: "recentlyAdded", value: "60", days: 60, weight: 1 }],
      noRepeatHours: 2,
      artistSeparation: 2,
    }),
  },
  {
    id: "80s-hits",
    name: "80s Hits",
    description: "Hits from the 1980s.",
    category: "Pop",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "1980-1989",
          min: 1980,
          max: 1989,
          weight: 1,
        },
      ],
      noRepeatHours: 4,
    }),
  },
  {
    id: "90s-hits",
    name: "90s Hits",
    description: "Hits from the 1990s.",
    category: "Pop",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "1990-1999",
          min: 1990,
          max: 1999,
          weight: 1,
        },
      ],
      noRepeatHours: 4,
    }),
  },
  {
    id: "2000s-hits",
    name: "2000s Hits",
    description: "Hits from the 2000s.",
    category: "Pop",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "2000-2009",
          min: 2000,
          max: 2009,
          weight: 1,
        },
      ],
      noRepeatHours: 4,
    }),
  },
  {
    id: "2010s-hits",
    name: "2010s Hits",
    description: "Hits from the 2010s.",
    category: "Pop",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "2010-2019",
          min: 2010,
          max: 2019,
          weight: 1,
        },
      ],
      noRepeatHours: 4,
    }),
  },
  {
    id: "throwback",
    name: "Throwback",
    description: "Tracks from the 60s–90s.",
    category: "Pop",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "1960-1999",
          min: 1960,
          max: 1999,
          weight: 1,
        },
      ],
      noRepeatHours: 5,
    }),
  },

  // ---- Urban / Hip-Hop ----
  {
    id: "hip-hop",
    name: "Hip-Hop",
    description: "Hip-hop and rap.",
    category: "Urban",
    rules: R({
      include: [{ type: "genre", value: "Hip Hop", weight: 1 }],
      noRepeatHours: 4,
    }),
  },
  {
    id: "rnb-soul",
    name: "R&B / Soul",
    description: "R&B and soul.",
    category: "Urban",
    rules: R({
      include: [
        { type: "genre", value: "R&B", weight: 1 },
        { type: "genre", value: "Soul", weight: 1 },
      ],
      noRepeatHours: 4,
    }),
  },
  {
    id: "reggae",
    name: "Reggae",
    description: "Reggae and dub.",
    category: "Urban",
    rules: R({
      include: [{ type: "genre", value: "Reggae", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "latin",
    name: "Latin",
    description: "Latin music.",
    category: "Urban",
    rules: R({
      include: [{ type: "genre", value: "Latin", weight: 1 }],
      noRepeatHours: 3,
    }),
  },

  // ---- Electronic ----
  {
    id: "electronic",
    name: "Electronic",
    description: "Electronic / EDM.",
    category: "Electronic",
    rules: R({
      include: [{ type: "genre", value: "Electronic", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "dance",
    name: "Dance",
    description: "Dance and club tracks.",
    category: "Electronic",
    rules: R({
      include: [{ type: "genre", value: "Dance", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "ambient",
    name: "Ambient / Chill",
    description: "Ambient and chillout.",
    category: "Electronic",
    rules: R({
      include: [{ type: "genre", value: "Ambient", weight: 1 }],
      noRepeatHours: 3,
      crossfadeSec: 4,
    }),
  },

  // ---- Mellow / Acoustic ----
  {
    id: "jazz",
    name: "Jazz",
    description: "Jazz of all eras.",
    category: "Mellow",
    rules: R({
      include: [{ type: "genre", value: "Jazz", weight: 1 }],
      noRepeatHours: 3,
      artistSeparation: 2,
      crossfadeSec: 3,
    }),
  },
  {
    id: "classical",
    name: "Classical",
    description: "Classical music.",
    category: "Mellow",
    rules: R({
      include: [{ type: "genre", value: "Classical", weight: 1 }],
      noRepeatHours: 4,
      crossfadeSec: 4,
    }),
  },
  {
    id: "blues",
    name: "Blues",
    description: "Blues.",
    category: "Mellow",
    rules: R({
      include: [{ type: "genre", value: "Blues", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "folk",
    name: "Folk / Acoustic",
    description: "Folk and acoustic.",
    category: "Mellow",
    rules: R({
      include: [{ type: "genre", value: "Folk", weight: 1 }],
      noRepeatHours: 3,
    }),
  },
  {
    id: "country",
    name: "Country",
    description: "Country music.",
    category: "Mellow",
    rules: R({
      include: [{ type: "genre", value: "Country", weight: 1 }],
      noRepeatHours: 3,
    }),
  },

  // ---- Mixes ----
  {
    id: "party-mix",
    name: "Party Mix",
    description: "Upbeat mix of pop, rock, dance and hip-hop.",
    category: "Mixes",
    rules: R({
      include: [
        { type: "genre", value: "Pop", weight: 1 },
        { type: "genre", value: "Rock", weight: 1 },
        { type: "genre", value: "Dance", weight: 1 },
        { type: "genre", value: "Hip Hop", weight: 1 },
      ],
      noRepeatHours: 3,
      artistSeparation: 2,
    }),
  },
  {
    id: "workout",
    name: "Workout",
    description: "High-energy tracks for workouts.",
    category: "Mixes",
    rules: R({
      include: [
        { type: "genre", value: "Rock", weight: 1 },
        { type: "genre", value: "Electronic", weight: 1 },
        { type: "genre", value: "Hip Hop", weight: 1 },
        { type: "genre", value: "Pop", weight: 1 },
      ],
      noRepeatHours: 2,
      artistSeparation: 2,
    }),
  },
  {
    id: "chill-mix",
    name: "Chill Mix",
    description: "Relaxed mix of jazz, ambient, folk and classical.",
    category: "Mixes",
    rules: R({
      include: [
        { type: "genre", value: "Jazz", weight: 1 },
        { type: "genre", value: "Ambient", weight: 1 },
        { type: "genre", value: "Folk", weight: 1 },
        { type: "genre", value: "Classical", weight: 1 },
      ],
      noRepeatHours: 4,
      crossfadeSec: 4,
    }),
  },
  {
    id: "road-trip",
    name: "Road Trip",
    description: "Sing-along classics from the 70s–90s.",
    category: "Mixes",
    rules: R({
      include: [
        {
          type: "yearRange",
          value: "1970-1999",
          min: 1970,
          max: 1999,
          weight: 1,
        },
      ],
      noRepeatHours: 5,
    }),
  },
];

export function getPreset(id: string): StationPreset | undefined {
  return STATION_PRESETS.find((p) => p.id === id);
}
