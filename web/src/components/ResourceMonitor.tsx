import { useEffect, useState } from "react";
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

export default function ResourceMonitor() {
  const [m, setM] = useState<Metrics | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api<Metrics>("/api/metrics");
        if (active) {
          setM(data);
          setErr(false);
        }
      } catch {
        if (active) setErr(true);
      }
    }
    load();
    const id = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const memPct = m
    ? Math.min(100, (m.memory.heapUsed / Math.max(m.memory.heapTotal, 1)) * 100)
    : 0;
  const cpuPct = m
    ? Math.min(100, (m.cpu.load1 / Math.max(m.cpu.cores, 1)) * 100)
    : 0;

  return (
    <div className="resource-monitor" aria-label="Resource monitor">
      <div
        className="muted-2"
        style={{
          marginBottom: 6,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        Resource monitor
      </div>
      <div className="res-row">
        <span className="res-label">Memory</span>
        <div className="res-bar">
          <div className="res-bar-fill" style={{ width: `${memPct}%` }} />
        </div>
        <span className="res-val">
          {m ? `${(m.memory.heapUsed / 1048576).toFixed(0)} MB` : "—"}
        </span>
      </div>
      <div className="res-row">
        <span className="res-label">CPU</span>
        <div className="res-bar">
          <div className="res-bar-fill cpu" style={{ width: `${cpuPct}%` }} />
        </div>
        <span className="res-val">{m ? `${m.cpu.load1.toFixed(2)}` : "—"}</span>
      </div>
      <div className="muted-2" style={{ marginTop: 6 }}>
        {m
          ? `${m.app.stations} stations · ${m.app.activeStations} active · ${m.app.connections} conns`
          : err
            ? "unavailable"
            : "loading…"}
      </div>
      <div className="muted-2">
        {m
          ? `up ${Math.floor(m.uptimeSec / 60)}m${m.uptimeSec % 60}s · click for details`
          : ""}
      </div>
    </div>
  );
}
