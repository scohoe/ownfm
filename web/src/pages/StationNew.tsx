import { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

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
  "genre", "artist", "album", "track",
  "decade", "year", "yearRange",
  "playlist", "all",
  "bitrate", "format",
  "rating", "playCount",
  "favorites", "recentlyAdded", "recentlyPlayed",
];

export default function StationNew({ edit = false }: { edit?: boolean }) {
  const nav = useNavigate();
  const { id } = useParams();
  const [name, setName] = useState("");
  const [mode, setMode] = useState("both");
  const [description, setDescription] = useState("");
  const [includes, setIncludes] = useState<Rule[]>([{ type: "genre", value: "", weight: 1 }]);
  const [excludes, setExcludes] = useState<Rule[]>([]);
  const [includeMode, setIncludeMode] = useState<"or" | "and">("or");
  const [artistSep, setArtistSep] = useState(3);
  const [noRepeat, setNoRepeat] = useState(6);
  const [crossfade, setCrossfade] = useState(2);
  const [connections, setConnections] = useState<any[]>([]);
  const [connId, setConnId] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string }[]>([]);
  const [decades, setDecades] = useState<number[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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
      setName(s.name); setMode(s.mode); setDescription(s.description);
      setIncludes(s.rules.include || []);
      setExcludes(s.rules.exclude || []);
      setIncludeMode(s.rules.groupCombine || s.rules.includeMode || s.rules.combine || "or");
      setArtistSep(s.rules.artistSeparation); setNoRepeat(s.rules.noRepeatHours); setCrossfade(s.rules.crossfadeSec);
    })();
  }, [edit, id]);

  function updateRule(list: Rule[], setList: (r: Rule[]) => void, i: number, patch: Partial<Rule>) {
    const next = [...list];
    next[i] = { ...next[i], ...patch };
    setList(next);
  }

  function normalizeRule(r: Rule) {
    const out: any = { type: r.type, value: (r.value || "").trim() || "*", weight: Number(r.weight) || 1 };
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
      .filter((r) => r.value.trim() !== "" || ["all", "favorites", "recentlyAdded", "recentlyPlayed"].includes(r.type));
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
      const r = await api<any>("/api/stations/preview", { method: "POST", body: JSON.stringify({ rules, connectionId: connId }) });
      setPreview(r);
    } catch (e: any) {
      setPreview({ error: e.message });
    } finally {
      setPreviewBusy(false);
    }
  }, [includes, excludes, includeMode, artistSep, noRepeat, crossfade, connId]);

  // auto-preview (debounced)
  useEffect(() => {
    const t = setTimeout(() => { runPreview(); }, 600);
    return () => clearTimeout(t);
  }, [runPreview]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const rules = buildRules();
    try {
      if (edit && id) {
        await api(`/api/stations/${id}`, { method: "PATCH", body: JSON.stringify({ name, mode, description, rules }) });
      } else {
        await api("/api/stations", { method: "POST", body: JSON.stringify({ name, mode, description, rules }) });
      }
      nav("/");
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  function loadPreset(pid: string) {
    const p = presets.find((x) => x.id === pid);
    if (!p) return;
    setIncludes(p.rules.include || []);
    setExcludes(p.rules.exclude || []);
    setIncludeMode(p.rules.groupCombine || p.rules.includeMode || p.rules.combine || "or");
    if (p.rules.artistSeparation != null) setArtistSep(p.rules.artistSeparation);
    if (p.rules.noRepeatHours != null) setNoRepeat(p.rules.noRepeatHours);
    if (p.rules.crossfadeSec != null) setCrossfade(p.rules.crossfadeSec);
  }

  // drag handlers
  function onDragStart(i: number) { setDragIndex(i); }
  function onDragOver(e: React.DragEvent) { e.preventDefault(); }
  function onDrop(i: number) {
    if (dragIndex == null || dragIndex === i) { setDragIndex(null); return; }
    const next = [...includes];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(i, 0, moved);
    setIncludes(next);
    setDragIndex(null);
  }

  const validationErrors: string[] = [];
  if (!name.trim() && edit === false) {} // name required handled by browser
  if (includes.length === 0) validationErrors.push("At least one include rule is required.");
  includes.forEach((r, i) => {
    const noValueNeeded = ["all", "favorites", "recentlyAdded", "recentlyPlayed"].includes(r.type);
    if (!noValueNeeded && !(r.value || "").trim()) validationErrors.push(`Include rule ${i + 1} is missing a value.`);
  });

  const renderValueInput = (r: Rule, onChange: (patch: Partial<Rule>) => void) => {
    switch (r.type) {
      case "genre":
        return (
          <select value={r.value} onChange={(e) => onChange({ value: e.target.value })}>
            <option value="">— pick genre —</option>
            {genres.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        );
      case "decade":
        return (
          <select value={r.value} onChange={(e) => onChange({ value: e.target.value })}>
            <option value="">— pick decade —</option>
            {decades.map((d) => <option key={d} value={String(d)}>{d}s</option>)}
          </select>
        );
      case "playlist":
        return (
          <select value={r.value} onChange={(e) => onChange({ value: e.target.value })}>
            <option value="">— pick playlist —</option>
            {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        );
      case "all":
        return <input value="*" disabled />;
      case "favorites":
        return <input value="favorites" disabled />;
      case "year":
        return <input type="number" placeholder="year" value={r.value} onChange={(e) => onChange({ value: e.target.value })} />;
      case "yearRange":
        return (
          <span className="row">
            <input type="number" placeholder="from" style={{ width: 80 }} value={r.min ?? ""} onChange={(e) => onChange({ min: e.target.value ? Number(e.target.value) : null })} />
            <input type="number" placeholder="to" style={{ width: 80 }} value={r.max ?? ""} onChange={(e) => onChange({ max: e.target.value ? Number(e.target.value) : null })} />
          </span>
        );
      case "bitrate":
        return (
          <span className="row">
            <input type="number" placeholder="min kbps" style={{ width: 90 }} value={r.min ?? ""} onChange={(e) => onChange({ min: e.target.value ? Number(e.target.value) : null })} />
            <input type="number" placeholder="max kbps" style={{ width: 90 }} value={r.max ?? ""} onChange={(e) => onChange({ max: e.target.value ? Number(e.target.value) : null })} />
          </span>
        );
      case "rating":
        return (
          <span className="row">
            <input type="number" step="0.5" placeholder="min rating" style={{ width: 90 }} value={r.min ?? ""} onChange={(e) => onChange({ min: e.target.value ? Number(e.target.value) : null })} />
            <input type="number" step="0.5" placeholder="max rating" style={{ width: 90 }} value={r.max ?? ""} onChange={(e) => onChange({ max: e.target.value ? Number(e.target.value) : null })} />
          </span>
        );
      case "playCount":
        return (
          <span className="row">
            <input type="number" placeholder="min plays" style={{ width: 90 }} value={r.min ?? ""} onChange={(e) => onChange({ min: e.target.value ? Number(e.target.value) : null })} />
            <input type="number" placeholder="max plays" style={{ width: 90 }} value={r.max ?? ""} onChange={(e) => onChange({ max: e.target.value ? Number(e.target.value) : null })} />
          </span>
        );
      case "recentlyAdded":
      case "recentlyPlayed":
        return <input type="number" placeholder="days" style={{ width: 80 }} value={r.days ?? r.value} onChange={(e) => onChange({ days: Number(e.target.value), value: e.target.value })} />;
      case "format":
        return <input placeholder="format (mp3, flac...)" value={r.value} onChange={(e) => onChange({ value: e.target.value })} />;
      case "album":
      case "track":
      case "artist":
      default:
        return <input placeholder={r.type} value={r.value} onChange={(e) => onChange({ value: e.target.value })} />;
    }
  };

  const RuleEditor = ({ list, setList, title, allowWeight }: { list: Rule[]; setList: (r: Rule[]) => void; title: string; allowWeight: boolean }) => (
    <div className="card">
      <h3>{title}</h3>
      {list.map((r, i) => (
        <div
          className="row rule"
          key={i}
          draggable
          onDragStart={() => onDragStart(i)}
          onDragOver={onDragOver}
          onDrop={() => onDrop(i)}
          style={{ alignItems: "center" }}
        >
          <span style={{ cursor: "grab", paddingRight: 6 }}>☰</span>
          <select value={r.type} onChange={(e) => updateRule(list, setList, i, { type: e.target.value, value: "", min: null, max: null })}>
            {RULE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {renderValueInput(r, (patch) => updateRule(list, setList, i, patch))}
          {allowWeight && (
            <input type="number" step="0.1" min="0.1" style={{ width: 70 }} value={r.weight}
              onChange={(e) => updateRule(list, setList, i, { weight: Number(e.target.value) })} title="weight" />
          )}
          <input type="number" min="0" placeholder="cap" style={{ width: 60 }} value={r.limit ?? ""}
            onChange={(e) => updateRule(list, setList, i, { limit: e.target.value ? Number(e.target.value) : undefined })} title="cap/limit" />
          <button type="button" className="danger" onClick={() => setList(list.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" onClick={() => setList([...list, { type: "genre", value: "", weight: 1 }])}>+ add rule</button>
    </div>
  );

  return (
    <div>
      <h1>{edit ? "Edit station" : "New station"}</h1>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginBottom: 12 }}>
        <label style={{ flex: 1 }}>
          Preset
          <select onChange={(e) => { if (e.target.value) loadPreset(e.target.value); }} defaultValue="">
            <option value="">— choose a preset —</option>
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label style={{ flex: 1 }}>
          Connection (for preview)
          <select value={connId} onChange={(e) => setConnId(e.target.value)}>
            {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>

      {validationErrors.length > 0 && (
        <div className="warn" style={{ marginBottom: 12 }}>
          {validationErrors.map((e, i) => <div key={i}>{e}</div>)}
        </div>
      )}

      <form className="card" onSubmit={submit}>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label>Mode
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="both">Both (broadcast + personal)</option>
            <option value="broadcast">Broadcast only</option>
            <option value="personal">Personal only</option>
          </select>
        </label>
        <label>Description<input value={description} onChange={(e) => setDescription(e.target.value)} /></label>

        <div className="card" style={{ marginTop: 8 }}>
          <h3>Include combination</h3>
          <label>
            <select value={includeMode} onChange={(e) => setIncludeMode(e.target.value as "or" | "and")}>
              <option value="or">OR (any rule matches)</option>
              <option value="and">AND (all rules must match)</option>
            </select>
          </label>
        </div>

        <RuleEditor list={includes} setList={setIncludes} title="Include rules" allowWeight={true} />
        <RuleEditor list={excludes} setList={setExcludes} title="Exclude rules" allowWeight={false} />

        <div className="card">
          <h3>Playback</h3>
          <label>Artist separation (tracks)<input type="number" min="0" max="20" value={artistSep} onChange={(e) => setArtistSep(Number(e.target.value))} /></label>
          <label>No-repeat window (hours)<input type="number" min="0" max="168" value={noRepeat} onChange={(e) => setNoRepeat(Number(e.target.value))} /></label>
          <label>Crossfade (sec)<input type="number" min="0" max="30" value={crossfade} onChange={(e) => setCrossfade(Number(e.target.value))} /></label>
        </div>

        <button disabled={busy || validationErrors.length > 0}>{busy ? "Saving…" : (edit ? "Save" : "Create")}</button>
      </form>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Live pool preview {previewBusy && <span className="muted">(updating…)</span>}</h3>
        {preview?.error && <div className="error">{preview.error}</div>}
        {preview && !preview.error && (
          <div>
            <div><strong>{preview.poolSize}</strong> tracks · {preview.tracksPerHour?.toFixed?.(1)} tracks/hr · no-repeat cap {preview.noRepeatCap}h</div>
            {preview.warning && <div className="warn">{preview.warning}</div>}
            {preview.poolSize === 0 && <div className="warn">Pool is empty — broaden your rules.</div>}
            {preview.sample?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="muted">Sample tracks:</div>
                <ul className="queue">
                  {preview.sample.map((t: any) => <li key={t.key}>{t.title} — {t.artist} ({t.album}, {t.year})</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}