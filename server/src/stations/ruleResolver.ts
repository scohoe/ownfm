import type {
  Connector,
  RuleSpec,
  RuleGroup,
  StationRules,
  Track,
} from "../connectors/types.js";

function ruleLimit(r: { limit?: number; cap?: number }): number | undefined {
  return r.limit ?? r.cap;
}

function combineTracksUnion(results: Track[][]): Track[] {
  const pool = new Map<string, { track: Track; weight: number }>();
  for (const arr of results) {
    for (const t of arr) {
      const w = t.weight ?? 1;
      const ex = pool.get(t.key);
      if (ex) ex.weight += w;
      else pool.set(t.key, { track: { ...t, weight: w }, weight: w });
    }
  }
  return [...pool.values()].map((v) => {
    v.track.weight = v.weight;
    return v.track;
  });
}

function combineTracksIntersect(results: Track[][]): Track[] {
  if (results.length === 0) return [];
  const sets = results.map((arr) => new Set(arr.map((t) => t.key)));
  const keys = [...sets[0]].filter((k) => sets.every((s) => s.has(k)));
  const weightByKey = new Map<string, number>();
  const trackByKey = new Map<string, Track>();
  for (const arr of results) {
    for (const t of arr) {
      if (!keys.includes(t.key)) continue;
      weightByKey.set(t.key, (weightByKey.get(t.key) ?? 0) + (t.weight ?? 1));
      if (!trackByKey.has(t.key)) trackByKey.set(t.key, t);
    }
  }
  return keys.map((k) => {
    const t = { ...trackByKey.get(k)! };
    t.weight = weightByKey.get(k) ?? 1;
    return t;
  });
}

async function resolveOneRule(
  connector: Connector,
  rule: RuleSpec,
): Promise<Track[]> {
  const tracks = await (connector as any).resolveRule(rule);
  const lim = ruleLimit(rule);
  if (lim != null && lim >= 0) return tracks.slice(0, lim);
  return tracks;
}

async function resolveGroup(
  connector: Connector,
  group: RuleGroup,
): Promise<Track[]> {
  const ruleResults = await Promise.all(
    group.rules.map((r) => resolveOneRule(connector, r)),
  );
  const combined =
    group.mode === "and"
      ? combineTracksIntersect(ruleResults)
      : combineTracksUnion(ruleResults);
  // apply group weight multiplier
  if (group.weight && group.weight !== 1) {
    for (const t of combined) t.weight = (t.weight ?? 1) * group.weight;
  }
  const lim = ruleLimit(group);
  if (lim != null && lim >= 0) return combined.slice(0, lim);
  return combined;
}

export async function resolvePoolForConnector(
  connector: Connector,
  rules: StationRules,
): Promise<Track[]> {
  const groups: RuleGroup[] =
    rules.groups && rules.groups.length
      ? rules.groups
      : [
          {
            mode: (rules.includeMode ?? rules.combine ?? "or") as "and" | "or",
            rules: rules.include ?? [],
          },
        ];

  const groupCombine = (rules.groupCombine ??
    rules.includeMode ??
    rules.combine ??
    "or") as "and" | "or";

  const groupResults = await Promise.all(
    groups.map((g) => resolveGroup(connector, g)),
  );

  const included =
    groupCombine === "and"
      ? combineTracksIntersect(groupResults)
      : combineTracksUnion(groupResults);

  // excludes
  const excludedKeys = new Set<string>();
  for (const rule of rules.exclude ?? []) {
    try {
      const tracks = await (connector as any).resolveRule(rule);
      for (const t of tracks) excludedKeys.add(t.key);
    } catch {
      // ignore
    }
  }
  const filtered = included.filter((t) => !excludedKeys.has(t.key));
  return filtered;
}
