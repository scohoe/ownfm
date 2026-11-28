import { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../toast";

interface Rule {
  type: string;
  value: string;
  weight: number;
  min?: number | null;
  max?: number | null;
  limit?: number;
  days?: number;
  op?: string;
}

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
];

const RULE_LABELS: Record<string, string> = {
  genre: "Genre",
  artist: "Artist",
  album: "Album",
  track: "Track title",
  decade: "Decade",
  year: "Year",
  yearRange: "Year range",
  playlist: "Playlist",
  all: "All tracks",
  bitrate: "Bitrate (kbps)",
  format: "Format",
  rating: "Rating",
  playCount: "Play count",
  favorites: "Favorites",
  recentlyAdded: "Recently added",
  recentlyPlayed: "Recently played",
};

const NO_VALUE = ["all", "favorites", "recentlyAdded", "recentlyPlayed"];

const RULE_HINTS: Record<string, string> = {
  genre: "Match tracks by genre name.",
  artist: "Match tracks by artist name (contains).",
  album: "Match tracks by album name (contains).",
  track: "Match tracks by title (contains).",
  decade: "Tracks from a decade (e.g. 1980s).",
  year: "Tracks from a single year.",
  yearRange: "Tracks within a year range (min–max).",
  playlist: "All tracks in a media-server playlist.",
  all: "Every track in the library.",
  bitrate: "Filter by bitrate range (kbps).",
  format: "Filter by file format (mp3, flac, …).",
  rating: "Filter by rating range.",
  playCount: "Filter by play count range.",
  favorites: "Starred/favorite tracks.",
  recentlyAdded: "Added within N days.",
  recentlyPlayed: "Played within N days.",
};

export default function StationNew({ edit = false }: { edit?: boolean }) {
  const nav = useNavigate();
  const { id } = useParams();
  const toast = useToast();
  const [name, setName] = useState("");
  const [mode, setMode] = useState("both");
  const [description, setDescription] = useState("");
  const [includes, setIncludes] = useState<Rule[]>([
    { type: "genre", value: "", weight: 1 },
  ]);
  const [excludes, setExcludes] = useState<Rule[]>([]);
  const [includeMode, setIncludeMode] = useState<"or" | "and">("or");
  const [artistSep, setArtistSep] = useState(3);
  const [noRepeat, setNoRepeat] = useState(6);
  const [crossfade, setCrossfade] = useState(2);
  const [connections, setConnections] = useState<any[]>([]);
  const [connId, setConnId] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [decades, setDecades] = useState<number[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [dragInfo, setDragInfo] = useState<{
    list: "inc" | "exc";
    index: number;
  } | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({
    Essentials: true,
  });
  const [genresExpanded, setGenresExpanded] = useState(false);
  const [playlistsExpanded, setPlaylistsExpanded] = useState(false);
  const [presetQuery, setPresetQuery] = useState("");
  function toggleCat(cat: string) {
    setExpandedCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }

  useEffect(() => {
    (async () => {
      try {
        const conns = await api<any[]>("/api/connections");
        setConnections(conns);
        if (conns.length && !connId) setConnId(conns[0].id);
        const ps = await api<any[]>("/api/stations/presets");
        setPresets(ps);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!connId) return;
    (async () => {
      try {
        const m = await api<any>(`/api/connections/${connId}/meta`);
        setGenres(m.genres.map((g: any) => g.name));
        setPlaylists(m.playlists.map((p: any) => ({ id: p.id, name: p.name })));
        setDecades(m.decades);
      } catch {}
    })();
  }, [connId]);

  useEffect(() => {
    if (!edit || !id) return;
    (async () => {
      const s = await api<any>(`/api/stations/${id}`);
      setName(s.name);
      setMode(s.mode);
      setDescription(s.description);
      setIncludes(s.rules.include || []);
      setExcludes(s.rules.exclude || []);
      setIncludeMode(
        s.rules.groupCombine || s.rules.includeMode || s.rules.combine || "or",
      );
      setArtistSep(s.rules.artistSeparation);
      setNoRepeat(s.rules.noRepeatHours);
      setCrossfade(s.rules.crossfadeSec);
    })();
  }, [edit, id]);

  function updateRule(
    list: Rule[],
    setList: (r: Rule[]) => void,
    i: number,
    patch: Partial<Rule>,
  ) {
    const next = [...list];
    next[i] = { ...next[i], ...patch };
    setList(next);
  }

  function normalizeRule(r: Rule) {
    const out: any = {
      type: r.type,
      value: (r.value || "").trim() || "*",
      weight: Number(r.weight) || 1,
    };
    if (r.min != null && r.min !== ("" as any)) out.min = Number(r.min);
    if (r.max != null && r.max !== ("" as any)) out.max = Number(r.max);
    if (r.limit != null) out.limit = Number(r.limit);
    if (r.days != null) out.days = Number(r.days);
    if (r.op) out.op = r.op;
    return out;
  }

  function buildRules() {
    const inc = includes
      .map(normalizeRule)
      .filter((r) => r.value.trim() !== "" || NO_VALUE.includes(r.type));
    return {
      include: inc,
      exclude: excludes.map(normalizeRule),
      groupCombine: includeMode,
      includeMode,
      artistSeparation: Number(artistSep),
      noRepeatHours: Number(noRepeat),
      crossfadeSec: Number(crossfade),
    };
  }

  const runPreview = useCallback(async () => {
    if (!connId) return;
    setPreviewBusy(true);
    try {
      const rules = buildRules();
      const r = await api<any>("/api/stations/preview", {
        method: "POST",
        body: JSON.stringify({ rules, connectionId: connId }),
      });
      setPreview(r);
    } catch (e: any) {
      setPreview({ error: e.message });
    } finally {
      setPreviewBusy(false);
    }
  }, [includes, excludes, includeMode, artistSep, noRepeat, crossfade, connId]);

  useEffect(() => {
    const t = setTimeout(() => {
      runPreview();
    }, 600);
    return () => clearTimeout(t);
  }, [runPreview]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const rules = buildRules();
    try {
      if (edit && id) {
        await api(`/api/stations/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ name, mode, description, rules }),
        });
      } else {
        await api("/api/stations", {
          method: "POST",
          body: JSON.stringify({ name, mode, description, rules }),
        });
      }
      toast.push(edit ? "Station updated" : "Station created", "success");
      nav("/");
    } catch (e: any) {
      setErr(e.message);
      toast.push(e.message || "Save failed", "error");
    } finally {
      setBusy(false);
    }
  }

  function loadPreset(pid: string) {
    const p = presets.find((x) => x.id === pid);
    if (!p) return;
    setIncludes(p.rules.include || []);
    setExcludes(p.rules.exclude || []);
    setIncludeMode(
      p.rules.groupCombine || p.rules.includeMode || p.rules.combine || "or",
    );
    if (p.rules.artistSeparation != null)
      setArtistSep(p.rules.artistSeparation);
    if (p.rules.noRepeatHours != null) setNoRepeat(p.rules.noRepeatHours);
    if (p.rules.crossfadeSec != null) setCrossfade(p.rules.crossfadeSec);
    setActivePreset(pid);
    setName(p.name);
    toast.push(`Loaded preset "${p.name}"`, "success");
  }

  // drag handlers (per-list)
  function onDragStart(list: "inc" | "exc", i: number) {
    setDragInfo({ list, index: i });
  }
  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
  }
  function onDrop(list: "inc" | "exc", i: number) {
    if (!dragInfo || dragInfo.list !== list || dragInfo.index === i) {
      setDragInfo(null);
      return;
    }
    const setter = list === "inc" ? setIncludes : setExcludes;
    const src = list === "inc" ? includes : excludes;
    const next = [...src];
    const [moved] = next.splice(dragInfo.index, 1);
    next.splice(i, 0, moved);
    setter(next);
    setDragInfo(null);
  }

  const validationErrors: string[] = [];
  if (includes.length === 0)
    validationErrors.push("At least one include rule is required.");
  includes.forEach((r, i) => {
    const noValueNeeded = NO_VALUE.includes(r.type);
    if (!noValueNeeded && !(r.value || "").trim())
      validationErrors.push(`Include rule ${i + 1} is missing a value.`);
  });
  if (!name.trim() && edit) validationErrors.push("Station name is required.");

  const removeRule = (
    list: Rule[],
    setList: (r: Rule[]) => void,
    i: number,
  ) => {
    setList(list.filter((_, j) => j !== i));
  };

  const renderValueInput = (
    r: Rule,
    onChange: (patch: Partial<Rule>) => void,
  ) => {
    switch (r.type) {
      case "genre":
        return (
          <select
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
            aria-label="Genre"
          >
            <option value="">— pick genre —</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        );
      case "decade":
        return (
          <select
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
            aria-label="Decade"
          >
            <option value="">— pick decade —</option>
            {decades.map((d) => (
              <option key={d} value={String(d)}>
                {d}s
              </option>
            ))}
          </select>
        );
      case "playlist":
        return (
          <select
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
            aria-label="Playlist"
          >
            <option value="">— pick playlist —</option>
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        );
      case "all":
        return <input value="*" disabled aria-label="all tracks" />;
      case "favorites":
        return <input value="favorites" disabled aria-label="favorites" />;
      case "year":
        return (
          <input
            type="number"
            placeholder="year"
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
          />
        );
      case "yearRange":
        return (
          <span className="row">
            <input
              type="number"
              placeholder="from"
              style={{ width: 80 }}
              value={r.min ?? ""}
              onChange={(e) =>
                onChange({
                  min: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
            <input
              type="number"
              placeholder="to"
              style={{ width: 80 }}
              value={r.max ?? ""}
              onChange={(e) =>
                onChange({
                  max: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </span>
        );
      case "bitrate":
        return (
          <span className="row">
            <input
              type="number"
              placeholder="min kbps"
              style={{ width: 90 }}
              value={r.min ?? ""}
              onChange={(e) =>
                onChange({
                  min: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
            <input
              type="number"
              placeholder="max kbps"
              style={{ width: 90 }}
              value={r.max ?? ""}
              onChange={(e) =>
                onChange({
                  max: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </span>
        );
      case "rating":
        return (
          <span className="row">
            <input
              type="number"
              step="0.5"
              placeholder="min rating"
              style={{ width: 90 }}
              value={r.min ?? ""}
              onChange={(e) =>
                onChange({
                  min: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
            <input
              type="number"
              step="0.5"
              placeholder="max rating"
              style={{ width: 90 }}
              value={r.max ?? ""}
              onChange={(e) =>
                onChange({
                  max: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </span>
        );
      case "playCount":
        return (
          <span className="row">
            <input
              type="number"
              placeholder="min plays"
              style={{ width: 90 }}
              value={r.min ?? ""}
              onChange={(e) =>
                onChange({
                  min: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
            <input
              type="number"
              placeholder="max plays"
              style={{ width: 90 }}
              value={r.max ?? ""}
              onChange={(e) =>
                onChange({
                  max: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </span>
        );
      case "recentlyAdded":
      case "recentlyPlayed":
        return (
          <input
            type="number"
            placeholder="days"
            style={{ width: 80 }}
            value={r.days ?? r.value}
            onChange={(e) =>
              onChange({ days: Number(e.target.value), value: e.target.value })
            }
          />
        );
      case "format":
        return (
          <input
            placeholder="format (mp3, flac...)"
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
          />
        );
      case "album":
      case "track":
      case "artist":
      default:
        return (
          <input
            placeholder={r.type}
            value={r.value}
            onChange={(e) => onChange({ value: e.target.value })}
          />
        );
    }
  };

  const RuleEditor = ({
    list,
    setList,
    title,
    allowWeight,
    listKey,
  }: {
    list: Rule[];
    setList: (r: Rule[]) => void;
    title: string;
    allowWeight: boolean;
    listKey: "inc" | "exc";
  }) => (
    <div className="card">
      <div className="between">
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span className="muted-2">
          {list.length} rule{list.length === 1 ? "" : "s"}
        </span>
      </div>
      {list.length === 0 && (
        <div className="muted" style={{ marginTop: 8 }}>
          No rules yet.
        </div>
      )}
      {list.length > 0 && (
        <div className="muted-2" style={{ marginTop: 4, marginBottom: 4 }}>
          Columns: rule type · value · weight (pick likelihood) · cap (max
          tracks from this rule). Drag ☰ to reorder.
        </div>
      )}
      {list.map((r, i) => {
        const missing = !NO_VALUE.includes(r.type) && !(r.value || "").trim();
        return (
          <div
            className="rule"
            key={i}
            draggable
            onDragStart={() => onDragStart(listKey, i)}
            onDragOver={onDragOver}
            onDrop={() => onDrop(listKey, i)}
            style={
              dragInfo?.list === listKey && dragInfo.index === i
                ? {
                    borderColor: "var(--accent)",
                    background: "var(--accent-soft)",
                  }
                : undefined
            }
          >
            <span className="handle" aria-label="drag handle">
              ☰
            </span>
            <select
              value={r.type}
              onChange={(e) =>
                updateRule(list, setList, i, {
                  type: e.target.value,
                  value: "",
                  min: null,
                  max: null,
                })
              }
              aria-label="Rule type"
              title={RULE_HINTS[r.type]}
            >
              {RULE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {RULE_LABELS[t] || t}
                </option>
              ))}
            </select>
            <div style={{ flex: 2, minWidth: 120 }}>
              {renderValueInput(r, (patch) =>
                updateRule(list, setList, i, patch),
              )}
              {missing && (
                <div
                  className="muted-2"
                  style={{ color: "var(--warn)", marginTop: 2 }}
                >
                  value required
                </div>
              )}
            </div>
            {allowWeight && (
              <input
                type="number"
                step="0.1"
                min="0.1"
                style={{ width: 70 }}
                value={r.weight}
                onChange={(e) =>
                  updateRule(list, setList, i, {
                    weight: Number(e.target.value),
                  })
                }
                title="weight"
                aria-label="weight"
              />
            )}
            <input
              type="number"
              min="0"
              placeholder="cap"
              style={{ width: 60 }}
              value={r.limit ?? ""}
              onChange={(e) =>
                updateRule(list, setList, i, {
                  limit: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              title="cap/limit"
              aria-label="cap"
            />
            <button
              type="button"
              className="remove"
              onClick={() => removeRule(list, setList, i)}
              aria-label="remove rule"
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="btn secondary sm"
        style={{ marginTop: 8 }}
        onClick={() =>
          setList([...list, { type: "genre", value: "", weight: 1 }])
        }
      >
        + add rule
      </button>
    </div>
  );

  const currentPreset = presets.find((p) => p.id === activePreset);

  return (
    <div>
      <div className="between" style={{ marginBottom: 4 }}>
        <div>
          <h1>{edit ? "Edit station" : "New station"}</h1>
          <p className="muted">
            {edit
              ? "Update your station's rules and playback settings."
              : "Build a station from your media library."}
          </p>
        </div>
        <button
          className="btn ghost sm"
          onClick={() => setAdvanced((a) => !a)}
          aria-pressed={advanced}
        >
          {advanced ? "Simple mode" : "Advanced mode"}
        </button>
      </div>

      {err && <div className="error">{err}</div>}

      <div className="info" style={{ marginBottom: 12 }}>
        <strong>How rules work:</strong> Include rules define what enters the
        pool. Multiple rules combine with OR (union) or AND (intersection).
        Weight boosts a rule's share of picks. Cap limits how many tracks a rule
        contributes. Exclude rules remove matches. Artist separation and
        no-repeat window keep playback varied.
      </div>

      {/* Preset gallery */}
      {!edit && presets.length > 0 && (
        <div className="card">
          <div className="between">
            <h3 style={{ margin: 0 }}>Start from a preset</h3>
            <span className="muted-2">{presets.length} available</span>
          </div>
          <input
            type="search"
            placeholder="Search presets…"
            value={presetQuery}
            onChange={(e) => setPresetQuery(e.target.value)}
            aria-label="Search presets"
            style={{ marginTop: 8 }}
          />
          {(() => {
            const q = presetQuery.trim().toLowerCase();
            const filteredPresets = q
              ? presets.filter(
                  (p) =>
                    (p.name || "").toLowerCase().includes(q) ||
                    (p.description || "").toLowerCase().includes(q) ||
                    (p.category || "").toLowerCase().includes(q),
                )
              : presets;
            const groups: Record<string, any[]> = {};
            filteredPresets.forEach((p) => {
              const cat = p.category || "General";
              (groups[cat] ||= []).push(p);
            });
            const cats = Object.keys(groups).sort();
            if (filteredPresets.length === 0) {
              return (
                <div className="muted" style={{ marginTop: 8 }}>
                  No presets match "{presetQuery}".
                </div>
              );
            }
            return cats.map((cat) => {
              const open = q ? true : !!expandedCats[cat];
              return (
                <div key={cat} style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => toggleCat(cat)}
                    aria-expanded={open}
                    style={{
                      padding: "4px 8px",
                      width: "100%",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        fontSize: 12,
                      }}
                    >
                      {cat} ({groups[cat].length})
                    </span>
                    <span>{open ? "▾" : "▸"}</span>
                  </button>
                  {open && (
                    <div className="preset-grid" style={{ marginTop: 6 }}>
                      {groups[cat].map((p) => (
                        <div
                          key={p.id}
                          className="preset-card preset-card-sm"
                          onClick={() => loadPreset(p.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") loadPreset(p.id);
                          }}
                          style={
                            activePreset === p.id
                              ? {
                                  borderColor: "var(--accent)",
                                  background: "var(--accent-soft)",
                                }
                              : undefined
                          }
                        >
                          <h4>{p.name}</h4>
                          <div className="desc">
                            {p.description || "No description"}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            });
          })()}
          {currentPreset && (
            <div className="info" style={{ marginTop: 8 }}>
              Loaded "{currentPreset.name}" — tweak rules below, then create.
            </div>
          )}
        </div>
      )}

      {/* Dynamic genre presets from selected connection */}
      {!edit && (genres.length > 0 || playlists.length > 0) && (
        <div className="card">
          <h3 style={{ margin: 0 }}>From your library</h3>
          <p className="muted" style={{ marginTop: 4 }}>
            One-click stations built from your connected library.
          </p>

          {genres.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => setGenresExpanded((v) => !v)}
                aria-expanded={genresExpanded}
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  padding: "4px 8px",
                }}
              >
                <span
                  style={{
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    fontSize: 12,
                  }}
                >
                  Genres ({genres.length})
                </span>
                <span>{genresExpanded ? "▾" : "▸"}</span>
              </button>
              {genresExpanded && (
                <div className="preset-grid" style={{ marginTop: 6 }}>
                  {genres
                    .filter(
                      (g) =>
                        !presetQuery.trim() ||
                        g
                          .toLowerCase()
                          .includes(presetQuery.trim().toLowerCase()),
                    )
                    .map((g) => (
                      <div
                        key={g}
                        className="preset-card preset-card-sm"
                        onClick={() => {
                          setIncludes([{ type: "genre", value: g, weight: 1 }]);
                          setExcludes([]);
                          setIncludeMode("or");
                          setActivePreset(null);
                          setName(g);
                          toast.push(`Loaded genre "${g}"`, "success");
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            setIncludes([
                              { type: "genre", value: g, weight: 1 },
                            ]);
                            setExcludes([]);
                            setIncludeMode("or");
                            setActivePreset(null);
                            setName(g);
                          }
                        }}
                      >
                        <h4>{g}</h4>
                        <div className="desc">All tracks tagged {g}.</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {playlists.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => setPlaylistsExpanded((v) => !v)}
                aria-expanded={playlistsExpanded}
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  padding: "4px 8px",
                }}
              >
                <span
                  style={{
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    fontSize: 12,
                  }}
                >
                  Playlists ({playlists.length})
                </span>
                <span>{playlistsExpanded ? "▾" : "▸"}</span>
              </button>
              {playlistsExpanded && (
                <div className="preset-grid" style={{ marginTop: 6 }}>
                  {playlists
                    .filter(
                      (p) =>
                        !presetQuery.trim() ||
                        p.name
                          .toLowerCase()
                          .includes(presetQuery.trim().toLowerCase()),
                    )
                    .map((p) => (
                      <div
                        key={p.id}
                        className="preset-card preset-card-sm"
                        onClick={() => {
                          setIncludes([
                            { type: "playlist", value: p.id, weight: 1 },
                          ]);
                          setExcludes([]);
                          setIncludeMode("or");
                          setActivePreset(null);
                          setName(p.name);
                          toast.push(`Loaded playlist "${p.name}"`, "success");
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            setIncludes([
                              { type: "playlist", value: p.id, weight: 1 },
                            ]);
                            setExcludes([]);
                            setIncludeMode("or");
                            setActivePreset(null);
                            setName(p.name);
                          }
                        }}
                      >
                        <h4>{p.name}</h4>
                        <div className="desc">All tracks in this playlist.</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="row" style={{ marginBottom: 12 }}>
        <label style={{ flex: 1 }}>
          Connection (for preview)
          <select value={connId} onChange={(e) => setConnId(e.target.value)}>
            {connections.length === 0 && (
              <option value="">No connections</option>
            )}
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type})
              </option>
            ))}
          </select>
          <span className="hint">Used for live pool preview only.</span>
        </label>
      </div>

      {validationErrors.length > 0 && (
        <div className="warn" style={{ marginBottom: 12 }}>
          {validationErrors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}

      <form className="card" onSubmit={submit}>
        <div className="grid-2">
          <label>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Jazz Nights"
            />
          </label>
          <label>
            Mode
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="both">Both (broadcast + personal)</option>
              <option value="broadcast">Broadcast only</option>
              <option value="personal">Personal only</option>
            </select>
          </label>
        </div>
        <label>
          Description
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional"
          />
        </label>

        <div className="card flat" style={{ marginTop: 8 }}>
          <h3 style={{ marginTop: 0 }}>Include combination</h3>
          <label>
            <select
              value={includeMode}
              onChange={(e) => setIncludeMode(e.target.value as "or" | "and")}
            >
              <option value="or">OR — any rule matches (broader pool)</option>
              <option value="and">
                AND — all rules must match (narrower pool)
              </option>
            </select>
            <span className="hint">How multiple include rules combine.</span>
          </label>
        </div>

        <RuleEditor
          list={includes}
          setList={setIncludes}
          title="Include rules"
          allowWeight={true}
          listKey="inc"
        />
        <RuleEditor
          list={excludes}
          setList={setExcludes}
          title="Exclude rules"
          allowWeight={false}
          listKey="exc"
        />

        {advanced && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Playback</h3>
            <div className="grid-2">
              <label>
                Artist separation (tracks)
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={artistSep}
                  onChange={(e) => setArtistSep(Number(e.target.value))}
                />
                <span className="hint">
                  Minimum tracks between same artist. Higher = less repetition
                  of an artist.
                </span>
              </label>
              <label>
                No-repeat window (hours)
                <input
                  type="number"
                  min="0"
                  max="168"
                  value={noRepeat}
                  onChange={(e) => setNoRepeat(Number(e.target.value))}
                />
                <span className="hint">
                  A track won't repeat within this many hours. Auto-capped by
                  pool size.
                </span>
              </label>
              <label>
                Crossfade (sec)
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={crossfade}
                  onChange={(e) => setCrossfade(Number(e.target.value))}
                />
              </label>
            </div>
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <button disabled={busy || validationErrors.length > 0}>
            {busy ? (
              <>
                <span className="spinner" /> Saving…
              </>
            ) : edit ? (
              "Save changes"
            ) : (
              "Create station"
            )}
          </button>
          <button type="button" className="secondary" onClick={() => nav("/")}>
            Cancel
          </button>
        </div>
      </form>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="between">
          <h3 style={{ margin: 0 }}>
            Live pool preview{" "}
            {previewBusy && <span className="muted">(updating…)</span>}
          </h3>
          {preview && !preview.error && (
            <span
              className={`badge ${preview.poolSize === 0 ? "danger" : preview.poolSize < 20 ? "warn" : "success"} dot`}
            >
              {preview.poolSize === 0
                ? "Empty"
                : preview.poolSize < 20
                  ? "Small"
                  : "Healthy"}
            </span>
          )}
        </div>
        {preview?.error && (
          <div className="error" style={{ marginTop: 8 }}>
            {preview.error}
          </div>
        )}
        {preview && !preview.error && (
          <div style={{ marginTop: 8 }}>
            <div className="row">
              <span>
                <strong>{preview.poolSize}</strong> tracks
              </span>
              <span className="muted">·</span>
              <span>{preview.tracksPerHour?.toFixed?.(1)} tracks/hr</span>
              <span className="muted">·</span>
              <span>no-repeat cap {preview.noRepeatCap}h</span>
            </div>
            {preview.warning && (
              <div className="warn" style={{ marginTop: 8 }}>
                {preview.warning}
              </div>
            )}
            {preview.poolSize === 0 && (
              <div className="warn" style={{ marginTop: 8 }}>
                Pool is empty — broaden your rules.
              </div>
            )}
            {preview.sample?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="muted" style={{ marginBottom: 4 }}>
                  Sample tracks:
                </div>
                <ul className="queue">
                  {preview.sample.map((t: any) => (
                    <li key={t.key}>
                      {t.title} — {t.artist} ({t.album}, {t.year})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {!preview && !previewBusy && (
          <div className="muted" style={{ marginTop: 8 }}>
            Add rules to see a preview.
          </div>
        )}
      </div>
    </div>
  );
}
