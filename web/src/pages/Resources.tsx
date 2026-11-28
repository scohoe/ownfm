import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

interface Metrics {
  uptimeSec: number;
  memory: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
    external: number;
  };
  cpu: { load1: number; load5: number; load15: number; cores: number };
  app: { stations: number; activeStations: number; connections: number };
  timestamp: string;
}

interface Station {
  id: string;
  name: string;
  mode: string;
  active: boolean;
  poolSize?: number | null;
}

export default function Resources() {
  const [m, setM] = useState<Metrics | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [err, setErr] = useState("");

  async function load() {
    try {
      const [metrics, st] = await Promise.all([
        api<Metrics>("/api/metrics"),
        api<Station[]>("/api/stations?resources=1"),
      ]);
      setM(metrics);
      setStations(st);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, []);

  const memPct = m
    ? Math.min(100, (m.memory.heapUsed / Math.max(m.memory.heapTotal, 1)) * 100)
    : 0;
  const cpuPct = m
    ? Math.min(100, (m.cpu.load1 / Math.max(m.cpu.cores, 1)) * 100)
    : 0;
  const rssMb = m ? (m.memory.rss / 1048576).toFixed(0) : "—";
  const heapUsedMb = m ? (m.memory.heapUsed / 1048576).toFixed(0) : "—";
  const heapTotalMb = m ? (m.memory.heapTotal / 1048576).toFixed(0) : "—";

  return (
    <div>
      <div className="between" style={{ marginBottom: 4 }}>
        <div>
          <h1>Resource &amp; status monitor</h1>
          <p className="muted">Live usage of the OwnFM app and its stations.</p>
        </div>
        <Link to="/" className="btn ghost sm">
          ← Stations
        </Link>
      </div>

      {err && <div className="error">{err}</div>}

      {m && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Process</h3>
            <div className="row gap-lg">
              <div>
                <div className="muted-2">Uptime</div>
                <div>
                  <strong>
                    {Math.floor(m.uptimeSec / 60)}m {m.uptimeSec % 60}s
                  </strong>
                </div>
              </div>
              <div>
                <div className="muted-2">CPU load (1m)</div>
                <div>
                  <strong>{m.cpu.load1.toFixed(2)}</strong>{" "}
                  <span className="muted-2">/ {m.cpu.cores} cores</span>
                </div>
              </div>
              <div>
                <div className="muted-2">Last update</div>
                <div>
                  <strong>{new Date(m.timestamp).toLocaleTimeString()}</strong>
                </div>
              </div>
            </div>
            <div className="station-res" style={{ marginTop: 12 }}>
              <span className="muted-2" style={{ width: 60 }}>
                CPU
              </span>
              <div className="res-bar">
                <div
                  className="res-bar-fill cpu"
                  style={{ width: `${cpuPct}%` }}
                />
              </div>
              <span className="res-val">{cpuPct.toFixed(0)}%</span>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Memory</h3>
            <div className="row gap-lg">
              <div>
                <div className="muted-2">RSS</div>
                <div>
                  <strong>{rssMb} MB</strong>
                </div>
              </div>
              <div>
                <div className="muted-2">Heap used</div>
                <div>
                  <strong>{heapUsedMb} MB</strong>
                </div>
              </div>
              <div>
                <div className="muted-2">Heap total</div>
                <div>
                  <strong>{heapTotalMb} MB</strong>
                </div>
              </div>
              <div>
                <div className="muted-2">External</div>
                <div>
                  <strong>{(m.memory.external / 1048576).toFixed(0)} MB</strong>
                </div>
              </div>
            </div>
            <div className="station-res" style={{ marginTop: 12 }}>
              <span className="muted-2" style={{ width: 60 }}>
                Heap
              </span>
              <div className="res-bar">
                <div className="res-bar-fill" style={{ width: `${memPct}%` }} />
              </div>
              <span className="res-val">{memPct.toFixed(0)}%</span>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Application</h3>
            <div className="row gap-lg">
              <div>
                <div className="muted-2">Stations</div>
                <div>
                  <strong>{m.app.stations}</strong>
                </div>
              </div>
              <div>
                <div className="muted-2">Active</div>
                <div>
                  <strong>{m.app.activeStations}</strong>
                </div>
              </div>
              <div>
                <div className="muted-2">Connections</div>
                <div>
                  <strong>{m.app.connections}</strong>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Stations</h3>
        {stations.length === 0 ? (
          <div className="muted">No stations.</div>
        ) : (
          <div className="meta">
            {stations.map((s) => (
              <div
                key={s.id}
                className="row between"
                style={{
                  padding: "6px 0",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div>
                  <strong>{s.name}</strong>{" "}
                  <span className="muted-2">({s.mode})</span>
                </div>
                <div className="muted-2">
                  {s.poolSize != null ? `${s.poolSize} tracks in pool` : "—"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
