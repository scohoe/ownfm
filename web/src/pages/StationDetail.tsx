import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";

interface Station { id: string; name: string; mode: string; description: string; rules: any }
interface Track { key: string; title: string; artist: string; album: string; playUrl: string; durationSec: number }

export default function StationDetail() {
  const { id } = useParams();
  const [station, setStation] = useState<Station | null>(null);
  const [info, setInfo] = useState<any>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const s = await api<Station>(`/api/stations/${id}`);
        setStation(s);
        const r = await api<any>(`/api/stations/${id}/resolve`, { method: "POST", body: "{}" });
        setInfo(r);
        if (s.mode === "broadcast" || s.mode === "both") {
          const st = await api<{ url: string }>(`/api/stations/${id}/stream`);
          setStreamUrl(st.url);
        }
        if (s.mode !== "broadcast") {
          const p = await api<{ tracks: Track[] }>(`/api/stations/${id}/personal?n=10`);
          setTracks(p.tracks);
        }
      } catch (e: any) { setErr(e.message); }
    })();
  }, [id]);

  useEffect(() => {
    if (audioRef.current && tracks.length && idx < tracks.length) {
      audioRef.current.src = tracks[idx].playUrl;
      audioRef.current.play().catch(() => {});
    }
  }, [idx, tracks]);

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

  const personal = station.mode !== "broadcast";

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
        </div>
      )}

      {streamUrl && (
        <div className="card">
          <h3>Broadcast stream</h3>
          <div className="muted">{streamUrl}</div>
          <audio src={streamUrl} controls preload="none" />
          <button onClick={() => api(`/api/stations/${station.id}/broadcast/refresh`, { method: "POST", body: "{}" }).then(() => alert("refreshed"))}>
            Refresh playlist
          </button>
        </div>
      )}

      {personal && tracks.length > 0 && (
        <div className="card">
          <h3>Now playing (personal)</h3>
          <div className="nowplaying">
            <div className="title">{tracks[idx]?.title}</div>
            <div className="artist">{tracks[idx]?.artist} — {tracks[idx]?.album}</div>
          </div>
          <audio ref={audioRef} controls onEnded={next} />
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
