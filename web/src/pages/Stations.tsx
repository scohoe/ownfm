import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

interface Station { id: string; name: string; mode: string; description: string; active: boolean; rules: any }

export default function Stations() {
  const [stations, setStations] = useState<Station[]>([]);
  const [err, setErr] = useState("");
  async function load() { setStations(await api<Station[]>("/api/stations")); }
  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function remove(id: string) {
    if (!confirm("Delete station?")) return;
    await api(`/api/stations/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div>
      <h1>Stations</h1>
      {err && <div className="error">{err}</div>}
      <div className="grid">
        {stations.map((s) => (
          <div className="card station" key={s.id}>
            <h3>{s.name}</h3>
            <div className="muted">{s.description || "—"}</div>
            <div className="row">
              <span className="badge">{s.mode}</span>
              <span className="badge">{s.rules.include.length} rules</span>
            </div>
            <div className="row">
              <Link to={`/stations/${s.id}`} className="btn">Open</Link>
              <Link to={`/stations/${s.id}/edit`} className="btn secondary">Edit</Link>
              <button onClick={() => remove(s.id)} className="danger">Delete</button>
            </div>
          </div>
        ))}
        {stations.length === 0 && <div className="muted">No stations yet. Create one.</div>}
      </div>
    </div>
  );
}
