import { z } from "zod";
import type { StationRules, RuleSpec, RuleGroup } from "../connectors/types.js";

const RULE_TYPES = [
  "genre",
  "artist",
  "album",
  "track",
  "decade",
  "year",
  "yearRange",
  "playlist",
  "all",
  "bitrate",
  "format",
  "rating",
  "playCount",
  "favorites",
  "recentlyAdded",
  "recentlyPlayed",
] as const;

export const RuleSpecSchema = z.object({
  type: z.enum(RULE_TYPES),
  value: z.string().default("*"),
  weight: z.number().min(0.1).default(1),
  min: z.number().nullable().optional(),
  max: z.number().nullable().optional(),
  op: z
    .enum(["eq", "gte", "lte", "gt", "lt", "between", "contains"])
    .optional(),
  limit: z.number().int().min(0).optional(),
  cap: z.number().int().min(0).optional(),
  days: z.number().int().min(0).optional(),
});

export const RuleGroupSchema = z.object({
  id: z.string().optional(),
  mode: z.enum(["and", "or"]).default("or"),
  rules: z.array(RuleSpecSchema).default([]),
  weight: z.number().min(0.1).optional(),
  limit: z.number().int().min(0).optional(),
  cap: z.number().int().min(0).optional(),
});

export const StationRulesSchema = z
  .object({
    include: z.array(RuleSpecSchema).default([]),
    exclude: z.array(RuleSpecSchema).default([]),
    groups: z.array(RuleGroupSchema).optional(),
    groupCombine: z.enum(["and", "or"]).optional(),
    includeMode: z.enum(["and", "or"]).optional(),
    combine: z.enum(["and", "or"]).optional(),
    artistSeparation: z.number().int().min(0).max(20).default(3),
    noRepeatHours: z.number().int().min(0).max(168).default(6),
    crossfadeSec: z.number().int().min(0).max(30).default(2),
    dayparting: z
      .array(
        z.object({
          hours: z.array(z.number().int()),
          overrides: z.record(z.string(), z.any()),
        }),
      )
      .optional(),
    introIdents: z.array(z.string()).optional(),
  })
  .refine(
    (r) =>
      (r.include?.length ?? 0) > 0 ||
      (r.groups?.some((g) => (g.rules?.length ?? 0) > 0) ?? false),
    { message: "at least one include rule is required" },
  );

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

function normRule(r: any): RuleSpec {
  const out: any = { ...r };
  if (out.limit == null && out.cap != null) out.limit = out.cap;
  if (out.value == null) out.value = "*";
  return out as RuleSpec;
}

function normGroup(g: any): RuleGroup {
  const out: any = { ...g };
  if (out.rules) out.rules = out.rules.map(normRule);
  if (out.limit == null && out.cap != null) out.limit = out.cap;
  if (!out.mode) out.mode = "or";
  return out as RuleGroup;
}

export function normalizeRules(raw: unknown): StationRules {
  const parsed = StationRulesSchema.parse(raw) as any;
  const groups = parsed.groups ? parsed.groups.map(normGroup) : undefined;
  const groupCombine =
    parsed.groupCombine ?? parsed.includeMode ?? parsed.combine ?? "or";
  const include = (parsed.include ?? []).map(normRule);
  const exclude = (parsed.exclude ?? []).map(normRule);
  const out: StationRules = {
    include,
    exclude,
    groups,
    groupCombine,
    artistSeparation: parsed.artistSeparation,
    noRepeatHours: parsed.noRepeatHours,
    crossfadeSec: parsed.crossfadeSec,
    dayparting: parsed.dayparting,
    introIdents: parsed.introIdents,
  };
  return out;
}

export function parseRules(raw: unknown): StationRules {
  return normalizeRules(raw);
}
