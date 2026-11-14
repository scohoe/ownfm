import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";

interface Station { id: string; name: string; mode: string; description: string; rules: any }
interface Track { key: string; title: string; artist: string; album: string; playUrl: string; durationSec: number }

export default function StationDetail() {
  const { id } = useParams();
  const [station, setStation] = useState<Station | null>(null);
  const [info, setInfo] = useState<any>(null);
  const [samples, setSamples] = useState<Track[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [playErr, setPlayErr] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);
  const broadcastRef = useRef<HTMLAudioElement>(null);

  const isBroadcast = station?.mode === "broadcast" || station?.mode === "both";
  const isPersonal = station?.mode === "personal" || station?.mode === "both";

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const s = await api<Station>(`/api/stations/${id}`);
        setStation(s);
        const r = await api<any>(`/api/stations/${id}/resolve`, { method: "POST", body: "{}" });
        setInfo(r);
        setSamples(r.sample || []);
        if (s.mode === "broadcast" || s.mode === "both") {
          const st = await api<{ url: string; liveUrl?: string }>(`/api/stations/${id}/stream`);
          setStreamUrl(st.liveUrl || st.url);
        }
        if (s.mode === "personal" || s.mode === "both") {
          const p = await api<{ tracks: Track[] }>(`/api/stations/${id}/personal?n=10`);
          setTracks(p.tracks);
        }
      } catch (e: any) { setErr(e.message); }
    })();
  }, [id]);

  // Auto-play the live broadcast stream (radio feel) when available.
  useEffect(() => {
    if (streamUrl && broadcastRef.current) {
      setPlayErr("");
      broadcastRef.current.src = streamUrl;
      broadcastRef.current.load();
      const p = broadcastRef.current.play();
      if (p) p.catch((e: any) => setPlayErr(e?.message || "autoplay blocked"));
    }
  }, [streamUrl]);

  // Personal mode: only load src when user advances; do not auto-play on mount.
  useEffect(() => {
    if (audioRef.current && tracks.length && idx < tracks.length) {
      audioRef.current.src = tracks[idx].playUrl;
      if (!isBroadcast) audioRef.current.play().catch(() => {});
    }
  }, [idx, tracks, isBroadcast]);

  function next() {
    if (idx + 1 < tracks.length) setIdx(idx + 1);
    else loadMore();
  }
  async function loadMore() {
    if (!id) return;
    const p = await api<{ tracks: Track[] }>(`/api/stations/${id}/personal?n=10`);
    setTracks((prev) => [...prev, ...p.tracks]);
    setIdx((i) => i + 1);
  }

  if (err) return <div className="error">{err}</div>;
  if (!station) return <div className="loading">Loading…</div>;

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{station.name}</h1>
        <Link to={`/stations/${station.id}/edit`} className="btn secondary">Edit</Link>
      </div>
      <div className="muted">{station.description}</div>

      {info && (
        <div className="card">
          <strong>Pool:</strong> {info.poolSize} tracks · {info.tracksPerHour?.toFixed(1)} tracks/hr ·
          no-repeat cap {info.noRepeatCap}h
          {info.warning && <div className="warn">{info.warning}</div>}
           {samples.length > 0 && (
             <div style={{ marginTop: 8 }}>
               <div className="muted">Sample tracks:</div>
               <ul className="queue">
                 {samples.map((t: any) => <li key={t.key}>{t.title} — {t.artist}</li>)}
               </ul>
             </div>
           )}
        </div>
      )}

      {isBroadcast && streamUrl && (
        <div className="card">
          <h3>Live broadcast (radio)</h3>
          <div className="muted">
            Tune in — same stream for everyone:{" "}
            <a href={streamUrl} target="_blank" rel="noopener noreferrer">{streamUrl}</a>
          </div>
          <audio ref={broadcastRef} controls />
          {playErr && <div className="warn" style={{ marginTop: 8 }}>Playback: {playErr} — click Play to start.</div>}
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => { setPlayErr(""); broadcastRef.current?.play().catch((e: any) => setPlayErr(e?.message || "play failed")); }}>Play</button>
            <button onClick={() => api(`/api/stations/${station.id}/broadcast/refresh`, { method: "POST", body: "{}" }).then(() => alert("playlist refreshed"))}>
              Refresh playlist
            </button>
          </div>
        </div>
      )}

      {isPersonal && tracks.length > 0 && (
        <div className="card">
          <h3>Personal (endless, non-repeating)</h3>
          <div className="nowplaying">
            <div className="title">{tracks[idx]?.title}</div>
            <div className="artist">{tracks[idx]?.artist} — {tracks[idx]?.album}</div>
          </div>
          <audio ref={audioRef} controls onEnded={next} preload="none" onError={() => setPlayErr("personal track failed to load")} />
          <div className="row">
            <button onClick={next}>Next</button>
            <span className="muted">track {idx + 1} of {tracks.length}</span>
          </div>
          <h4>Up next</h4>
          <ul className="queue">
            {tracks.slice(idx + 1, idx + 6).map((t) => (
              <li key={t.key}>{t.title} — {t.artist}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
