import { z } from "zod";
import type { StationRules, RuleSpec } from "../connectors/types.js";

export const RuleSpecSchema = z.object({
  type: z.enum(["genre", "artist", "decade", "playlist", "all"]),
  value: z.string().min(1),
  weight: z.number().min(0.1).default(1),
});

export const StationRulesSchema = z.object({
  include: z.array(RuleSpecSchema).min(1),
  exclude: z.array(RuleSpecSchema).default([]),
  artistSeparation: z.number().int().min(0).max(20).default(3),
  noRepeatHours: z.number().int().min(0).max(168).default(6),
  crossfadeSec: z.number().int().min(0).max(30).default(2),
  dayparting: z
    .array(z.object({ hours: z.array(z.number().int()), overrides: z.record(z.any()) }))
    .optional(),
  introIdents: z.array(z.string()).optional(),
});

export const CreateStationSchema = z.object({
  name: z.string().min(1).max(120),
  mode: z.enum(["broadcast", "personal", "both"]).default("both"),
  description: z.string().max(500).default(""),
  artwork: z.string().url().nullable().optional(),
  rules: StationRulesSchema,
  active: z.boolean().default(true),
});

export const PatchStationSchema = CreateStationSchema.partial();

export const CreateConnectionSchema = z.object({
  type: z.enum(["subsonic", "jellyfin", "plex", "emby"]),
  name: z.string().min(1).max(120),
  baseUrl: z.string().url(),
  auth: z.object({
    username: z.string().optional(),
    password: z.string().optional(),
    token: z.string().optional(),
    plexToken: z.string().optional(),
  }),
  libraryIds: z.array(z.string()).default([]),
});

export const PatchConnectionSchema = CreateConnectionSchema.partial();

export function parseRules(raw: unknown): StationRules {
  return StationRulesSchema.parse(raw);
}
