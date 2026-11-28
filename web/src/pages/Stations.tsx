import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../toast";

interface Station {
  id: string;
  name: string;
  mode: string;
  description: string;
  active: boolean;
  rules: any;
  createdAt?: string;
  updatedAt?: string;
}
interface NPInfo {
  title: string;
  artist: string;
  coverUrl: string | null;
}

type SortKey = "name" | "mode" | "rules";
type FilterMode = "all" | "broadcast" | "personal" | "both";

function isBroadcastMode(m: string) {
  return m === "broadcast" || m === "both";
}

/** Deterministic gradient per station id so cards are visually distinct. */
function avatarGradient(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 62% 48%), hsl(${(h + 46) % 360} 62% 34%))`;
}

export default function Stations() {
  const toast = useToast();
  const [stations, setStations] = useState<Station[]>([]);
  const [np, setNp] = useState<Record<string, NPInfo | null>>({});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  async function load() {
    setLoading(true);
    try {
      setStations(await api<Station[]>("/api/stations"));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  // Poll now-playing for broadcast stations (cheap: served from server state).
  useEffect(() => {
    const ids = stations
      .filter((s) => isBroadcastMode(s.mode) && s.active !== false)
      .map((s) => s.id);
    if (ids.length === 0) return;
    let alive = true;
    const poll = async () => {
      const results = await Promise.allSettled(
        ids.map((id) =>
          api<any>(`/api/stations/${id}/nowplaying`).catch(() => null),
        ),
      );
      if (!alive) return;
      const next: Record<string, NPInfo | null> = {};
      results.forEach((r, i) => {
        const t = r.status === "fulfilled" ? r.value?.track : null;
        next[ids[i]] = t
          ? {
              title: t.title ?? "",
              artist: t.artist ?? "",
              coverUrl: t.coverUrl ?? null,
            }
          : null;
      });
      setNp(next);
    };
    poll();
    const t = setInterval(poll, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [stations]);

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
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.description || "").toLowerCase().includes(q) ||
          s.mode.toLowerCase().includes(q),
      );
    }
    if (filterMode !== "all") {
      list = list.filter((s) => s.mode === filterMode);
    }
    list = [...list].sort((a, b) => {
      let va: any, vb: any;
      if (sortKey === "name") {
        va = a.name.toLowerCase();
        vb = b.name.toLowerCase();
      } else if (sortKey === "mode") {
        va = a.mode;
        vb = b.mode;
      } else {
        va = a.rules?.include?.length ?? 0;
        vb = b.rules?.include?.length ?? 0;
      }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [stations, query, filterMode, sortKey, sortDir]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("asc");
    }
  }

  const modeBadge = (m: string) => {
    if (m === "broadcast")
      return <span className="badge warn dot">Broadcast</span>;
    if (m === "personal")
      return <span className="badge accent dot">Personal</span>;
    return <span className="badge success dot">Both</span>;
  };

  const liveCount = stations.filter(
    (s) => isBroadcastMode(s.mode) && s.active !== false && np[s.id],
  ).length;

  const npRow = (s: Station) => {
    if (!isBroadcastMode(s.mode)) {
      return (
        <div className="np-row" aria-label="Personal mode">
          <span className="np-icon" aria-hidden="true">
            🎧
          </span>
          <div className="np-text">
            <span className="np-title muted">
              Personal · endless mix, on demand
            </span>
          </div>
        </div>
      );
    }
    const info = np[s.id];
    if (info) {
      return (
        <div className="np-row live" aria-label="Now playing">
          <span className="np-dot" aria-hidden="true" />
          {info.coverUrl ? (
            <img className="np-art" src={info.coverUrl} alt="" loading="lazy" />
          ) : (
            <span className="np-art np-art-fallback" aria-hidden="true">
              ♪
            </span>
          )}
          <div className="np-text">
            <span className="np-title" title={info.title}>
              {info.title}
            </span>
            <span className="np-artist" title={info.artist}>
              {info.artist || "Unknown artist"}
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className="np-row" aria-label="Live stream status">
        <span className="np-dot idle" aria-hidden="true" />
        <div className="np-text">
          <span className="np-title muted">
            {s.active === false ? "Stream inactive" : "Live · checking…"}
          </span>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div>
        <h1>Stations</h1>
        <div className="grid" style={{ marginTop: 16 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="card skel-card skeleton" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="between">
        <div>
          <h1>Stations</h1>
          <p className="muted">
            Build and manage your 24/7 radio stations.
            {stations.length > 0 && (
              <>
                {" "}
                <span className="badge success dot" style={{ marginLeft: 4 }}>
                  {liveCount} live
                </span>
              </>
            )}
          </p>
        </div>
        <Link to="/stations/new" className="btn">
          + New station
        </Link>
      </div>

      {err && <div className="error">{err}</div>}

      {stations.length > 0 && (
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search stations…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search stations"
          />
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as FilterMode)}
            aria-label="Filter by mode"
          >
            <option value="all">All modes</option>
            <option value="broadcast">Broadcast</option>
            <option value="personal">Personal</option>
            <option value="both">Both</option>
          </select>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Sort by"
          >
            <option value="name">Sort: Name</option>
            <option value="mode">Sort: Mode</option>
            <option value="rules">Sort: Rules</option>
          </select>
          <button
            className="btn ghost sm"
            onClick={() => toggleSort(sortKey)}
            aria-label="Toggle sort direction"
          >
            {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
          </button>
          <span className="muted-2">
            {filtered.length} of {stations.length}
          </span>
        </div>
      )}

      {stations.length === 0 ? (
        <div className="empty">
          <div className="icon">📻</div>
          <h3>No stations yet</h3>
          <p>
            Create your first station from your media library, or start from a
            preset.
          </p>
          <Link to="/stations/new" className="btn">
            Create station
          </Link>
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
              <div
                className="station-banner"
                style={{ background: avatarGradient(s.id) }}
              >
                <div className="station-banner-top">
                  <span className="station-banner-label">Station</span>
                  {modeBadge(s.mode)}
                </div>
                <h3 title={s.name}>{s.name}</h3>
              </div>
              <div className="desc">{s.description || "No description"}</div>
              {npRow(s)}
              <div className="meta-row">
                <span className="badge muted">
                  {s.rules?.include?.length ?? 0} rules
                </span>
                {s.active === false && (
                  <span className="badge danger">Inactive</span>
                )}
              </div>
              <div className="actions">
                <Link to={`/stations/${s.id}`} className="btn sm">
                  Open
                </Link>
                <Link
                  to={`/stations/${s.id}/player`}
                  className="btn secondary sm"
                >
                  ▶ Player
                </Link>
                <Link
                  to={`/stations/${s.id}/edit`}
                  className="btn secondary sm"
                >
                  Edit
                </Link>
                <button
                  className="btn danger sm"
                  onClick={() => remove(s.id, s.name)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
