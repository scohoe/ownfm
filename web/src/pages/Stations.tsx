import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../toast";

interface Station { id: string; name: string; mode: string; description: string; active: boolean; rules: any; poolSize?: number | null; createdAt?: string; updatedAt?: string }

type SortKey = "name" | "mode" | "rules";
type FilterMode = "all" | "broadcast" | "personal" | "both";

export default function Stations() {
  const toast = useToast();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  async function load() {
    setLoading(true);
    try {
      setStations(await api<Station[]>("/api/stations?resources=1"));
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function remove(id: string, name: string) {
    if (!confirm(`Delete station "${name}"? This cannot be undone.`)) return;
    // optimistic
    setStations((prev) => prev.filter((s) => s.id !== id));
    try {
      await api(`/api/stations/${id}`, { method: "DELETE" });
      toast.push(`Deleted "${name}"`, "success");
    } catch (e: any) {
      toast.push(e.message || "Delete failed", "error");
      await load();
    }
  }

  const filtered = useMemo(() => {
    let list = stations;
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        s.mode.toLowerCase().includes(q));
    }
    if (filterMode !== "all") {
      list = list.filter((s) => s.mode === filterMode);
    }
    list = [...list].sort((a, b) => {
      let va: any, vb: any;
      if (sortKey === "name") { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); }
      else if (sortKey === "mode") { va = a.mode; vb = b.mode; }
      else { va = a.rules?.include?.length ?? 0; vb = b.rules?.include?.length ?? 0; }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [stations, query, filterMode, sortKey, sortDir]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir("asc"); }
  }

  const modeBadge = (m: string) => {
    if (m === "broadcast") return <span className="badge warn dot">Broadcast</span>;
    if (m === "personal") return <span className="badge accent dot">Personal</span>;
    return <span className="badge success dot">Both</span>;
  };

  if (loading) {
    return (
      <div>
        <h1>Stations</h1>
        <div className="grid" style={{ marginTop: 16 }}>
          {[0,1,2].map((i) => <div key={i} className="card skel-card skeleton" />)}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="between">
        <div>
          <h1>Stations</h1>
          <p className="muted">Build and manage your 24/7 radio stations.</p>
        </div>
        <Link to="/stations/new" className="btn">+ New station</Link>
      </div>

      {err && <div className="error">{err}</div>}

      {stations.length > 0 && (
        <>
          <div className="toolbar">
            <input
            type="search"
            placeholder="Search stations…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search stations"
          />
          <select value={filterMode} onChange={(e) => setFilterMode(e.target.value as FilterMode)} aria-label="Filter by mode">
            <option value="all">All modes</option>
            <option value="broadcast">Broadcast</option>
            <option value="personal">Personal</option>
            <option value="both">Both</option>
          </select>
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} aria-label="Sort by">
            <option value="name">Sort: Name</option>
            <option value="mode">Sort: Mode</option>
            <option value="rules">Sort: Rules</option>
          </select>
          <button className="btn ghost sm" onClick={() => toggleSort(sortKey)} aria-label="Toggle sort direction">
            {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
          </button>
          <span className="muted-2">{filtered.length} of {stations.length}</span>
        </div>
        <div className="muted-2" style={{ marginTop: -4 }}>
          Search by name/description/mode. Filter by playback mode. Sort by name, mode, or rule count. Use the sort selector + arrow to change direction.
        </div>
        </>
      )}

      {stations.length === 0 ? (
        <div className="empty">
          <div className="icon">📻</div>
          <h3>No stations yet</h3>
          <p>Create your first station from your media library, or start from a preset.</p>
          <Link to="/stations/new" className="btn">Create station</Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty">
          <div className="icon">🔍</div>
          <h3>No matches</h3>
          <p>Try a different search or filter.</p>
        </div>
      ) : (
        <div className="grid">
          {filtered.map((s) => (
            <div className="card station-card" key={s.id}>
              <div className="card-head">
                <h3>{s.name}</h3>
                {modeBadge(s.mode)}
              </div>
              <div className="desc">{s.description || "No description"}</div>
              <div className="meta-row">
                <span className="badge muted">{s.rules?.include?.length ?? 0} rules</span>
                {s.poolSize != null && (
                  <span className={`badge ${s.poolSize === 0 ? "danger" : s.poolSize < 20 ? "warn" : "success"} dot`}>
                    {s.poolSize} tracks
                  </span>
                )}
                {s.active === false && <span className="badge danger">Inactive</span>}
              </div>
              {s.poolSize != null && (
                <div className="station-res">
                  <span className="muted-2">Resource</span>
                  <div className="res-bar"><div className="res-bar-fill" style={{ width: `${Math.min(100, (s.poolSize / 50) * 100)}%` }} /></div>
                </div>
              )}
              <div className="actions">
                <Link to={`/stations/${s.id}`} className="btn sm">Open</Link>
                <Link to={`/stations/${s.id}/edit`} className="btn secondary sm">Edit</Link>
                <button className="btn danger sm" onClick={() => remove(s.id, s.name)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
