import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

interface Rule { type: string; value: string; weight: number }
interface Station { id: string; name: string; mode: string; description: string; rules: any }

const RULE_TYPES = ["genre", "artist", "decade", "playlist", "all"];

export default function StationNew({ edit = false }: { edit?: boolean }) {
  const nav = useNavigate();
  const { id } = useParams();
  const [name, setName] = useState("");
  const [mode, setMode] = useState("both");
  const [description, setDescription] = useState("");
  const [includes, setIncludes] = useState<Rule[]>([{ type: "genre", value: "", weight: 1 }]);
  const [excludes, setExcludes] = useState<Rule[]>([]);
  const [artistSep, setArtistSep] = useState(3);
  const [noRepeat, setNoRepeat] = useState(6);
  const [crossfade, setCrossfade] = useState(2);
  const [genres, setGenres] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string }[]>([]);
  const [decades, setDecades] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // load first connection's meta for presets
    (async () => {
      try {
        const conns = await api<any[]>("/api/connections");
        if (conns.length) {
          const m = await api<any>(`/api/connections/${conns[0].id}/meta`);
          setGenres(m.genres.map((g: any) => g.name));
          setPlaylists(m.playlists.map((p: any) => ({ id: p.id, name: p.name })));
          setDecades(m.decades);
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!edit || !id) return;
    (async () => {
      const s = await api<Station>(`/api/stations/${id}`);
      setName(s.name); setMode(s.mode); setDescription(s.description);
      setIncludes(s.rules.include); setExcludes(s.rules.exclude);
      setArtistSep(s.rules.artistSeparation); setNoRepeat(s.rules.noRepeatHours); setCrossfade(s.rules.crossfadeSec);
    })();
  }, [edit, id]);

  function updateRule(list: Rule[], setList: (r: Rule[]) => void, i: number, patch: Partial<Rule>) {
    const next = [...list];
    next[i] = { ...next[i], ...patch };
    setList(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const rules = {
      include: includes.filter((r) => r.value.trim() !== "" || r.type === "all").map((r) => ({
        type: r.type, value: r.value.trim() || "*", weight: Number(r.weight) || 1,
      })),
      exclude: excludes.map((r) => ({ type: r.type, value: r.value.trim() || "*", weight: 1 })),
      artistSeparation: Number(artistSep),
      noRepeatHours: Number(noRepeat),
      crossfadeSec: Number(crossfade),
    };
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

  const RuleEditor = ({ list, setList, title }: { list: Rule[]; setList: (r: Rule[]) => void; title: string }) => (
    <div className="card">
      <h3>{title}</h3>
      {list.map((r, i) => (
        <div className="row rule" key={i}>
          <select value={r.type} onChange={(e) => updateRule(list, setList, i, { type: e.target.value, value: "" })}>
            {RULE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {r.type === "genre" ? (
            <select value={r.value} onChange={(e) => updateRule(list, setList, i, { value: e.target.value })}>
              <option value="">— pick genre —</option>
              {genres.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          ) : r.type === "decade" ? (
            <select value={r.value} onChange={(e) => updateRule(list, setList, i, { value: e.target.value })}>
              <option value="">— pick decade —</option>
              {decades.map((d) => <option key={d} value={String(d)}>{d}s</option>)}
            </select>
          ) : r.type === "playlist" ? (
            <select value={r.value} onChange={(e) => updateRule(list, setList, i, { value: e.target.value })}>
              <option value="">— pick playlist —</option>
              {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ) : r.type === "all" ? (
            <input value="*" disabled />
          ) : (
            <input placeholder="artist name" value={r.value} onChange={(e) => updateRule(list, setList, i, { value: e.target.value })} />
          )}
          {title.startsWith("Include") && (
            <input type="number" step="0.1" min="0.1" style={{ width: 70 }} value={r.weight}
              onChange={(e) => updateRule(list, setList, i, { weight: Number(e.target.value) })} title="weight" />
          )}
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

        <RuleEditor list={includes} setList={setIncludes} title="Include rules" />
        <RuleEditor list={excludes} setList={setExcludes} title="Exclude rules" />

        <div className="card">
          <h3>Playback</h3>
          <label>Artist separation (tracks)<input type="number" min="0" max="20" value={artistSep} onChange={(e) => setArtistSep(Number(e.target.value))} /></label>
          <label>No-repeat window (hours)<input type="number" min="0" max="168" value={noRepeat} onChange={(e) => setNoRepeat(Number(e.target.value))} /></label>
          <label>Crossfade (sec)<input type="number" min="0" max="30" value={crossfade} onChange={(e) => setCrossfade(Number(e.target.value))} /></label>
        </div>

        <button disabled={busy}>{busy ? "Saving…" : (edit ? "Save" : "Create")}</button>
      </form>
    </div>
  );
}
