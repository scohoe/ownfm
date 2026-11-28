import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../toast";

interface Station {
  id: string;
  name: string;
  mode: string;
  description: string;
  rules: any;
  active?: boolean;
}
interface Track {
  key: string;
  title: string;
  artist: string;
  album: string;
  playUrl: string;
  durationSec: number;
  year?: number;
}

type SectionId = "broadcast" | "personal" | "pool";

export default function StationDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [station, setStation] = useState<Station | null>(null);
  const [info, setInfo] = useState<any>(null);
  const [samples, setSamples] = useState<any[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [playErr, setPlayErr] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sectionOrder, setSectionOrder] = useState<SectionId[]>([]);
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
        const r = await api<any>(`/api/stations/${id}/resolve`, {
          method: "POST",
          body: "{}",
        });
        setInfo(r);
        setSamples(r.sample || []);
        if (s.mode === "broadcast" || s.mode === "both") {
          const st = await api<{ url: string; liveUrl?: string }>(
            `/api/stations/${id}/stream`,
          );
          setStreamUrl(st.url);
          setLiveUrl(st.liveUrl || st.url);
        }
        if (s.mode === "personal" || s.mode === "both") {
          const p = await api<{ tracks: Track[] }>(
            `/api/stations/${id}/personal?n=10`,
          );
          setTracks(p.tracks);
        }
        // compute applicable sections from loaded station
        const secs: SectionId[] = [];
        if (s.mode === "broadcast" || s.mode === "both") secs.push("broadcast");
        if (s.mode === "personal" || s.mode === "both") secs.push("personal");
        secs.push("pool");
        // load saved order
        try {
          const saved = JSON.parse(
            localStorage.getItem(`ownfm:stationDetail:order:v2:${id}`) || "[]",
          );
          if (Array.isArray(saved) && saved.length) {
            const filtered = saved.filter((x: string) =>
              secs.includes(x as SectionId),
            );
            const missing = secs.filter((x) => !filtered.includes(x));
            setSectionOrder([...filtered, ...missing] as SectionId[]);
          } else {
            setSectionOrder([...secs]);
          }
        } catch {
          setSectionOrder([...secs]);
        }
      } catch (e: any) {
        setErr(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (sectionOrder.length && id) {
      localStorage.setItem(
        `ownfm:stationDetail:order:v2:${id}`,
        JSON.stringify(sectionOrder),
      );
    }
  }, [sectionOrder, id]);

  // Auto-play the live broadcast stream (radio feel) when available.
  // Use the same-origin frame-aligned proxy (liveUrl) for in-page playback so
  // the media element gets a clean MP3 frame boundary and no CORS issues.
  useEffect(() => {
    const src = liveUrl || streamUrl;
    if (src && broadcastRef.current) {
      setPlayErr("");
      broadcastRef.current.src = src;
      broadcastRef.current.load();
      const p = broadcastRef.current.play();
      if (p) p.catch((e: any) => setPlayErr(e?.message || "autoplay blocked"));
    }
  }, [liveUrl, streamUrl]);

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
    try {
      const p = await api<{ tracks: Track[] }>(
        `/api/stations/${id}/personal?n=10`,
      );
      setTracks((prev) => [...prev, ...p.tracks]);
      setIdx((i) => i + 1);
    } catch (e: any) {
      toast.push(e.message || "Failed to load more", "error");
    }
  }

  async function refreshBroadcast() {
    if (!station) return;
    setRefreshing(true);
    try {
      await api(`/api/stations/${station.id}/broadcast/refresh`, {
        method: "POST",
        body: "{}",
      });
      toast.push("Playlist refreshed", "success");
    } catch (e: any) {
      toast.push(e.message || "Refresh failed", "error");
    } finally {
      setRefreshing(false);
    }
  }

  const moveSection = useCallback((sid: SectionId, dir: -1 | 1) => {
    setSectionOrder((prev) => {
      const i = prev.indexOf(sid);
      if (i < 0) return prev;
      const ni = i + dir;
      if (ni < 0 || ni >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[ni]] = [next[ni], next[i]];
      return next;
    });
  }, []);

  if (err) return <div className="error">{err}</div>;
  if (loading || !station) {
    return (
      <div>
        <div
          className="skeleton"
          style={{ height: 36, width: 260, marginBottom: 12 }}
        />
        <div className="card skeleton" style={{ height: 120 }} />
        <div className="card skeleton" style={{ height: 180 }} />
      </div>
    );
  }

  const poolHealth = info
    ? info.poolSize === 0
      ? "danger"
      : info.poolSize < 20
        ? "warn"
        : "success"
    : "muted";

  const renderSection = (sid: SectionId) => {
    const i = sectionOrder.indexOf(sid);
    const arrows = (
      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        <button
          className="btn ghost sm"
          onClick={() => moveSection(sid, -1)}
          disabled={i <= 0}
          aria-label="Move section up"
          title="Move up"
        >
          ↑
        </button>
        <button
          className="btn ghost sm"
          onClick={() => moveSection(sid, 1)}
          disabled={i >= sectionOrder.length - 1}
          aria-label="Move section down"
          title="Move down"
        >
          ↓
        </button>
      </div>
    );

    if (sid === "pool") {
      return (
        <div className="card" key="pool">
          <div className="between">
            <h3 style={{ margin: 0 }}>Pool health</h3>
            <span className={`badge ${poolHealth} dot`}>
              {info?.poolSize === 0
                ? "Empty"
                : info?.poolSize < 20
                  ? "Small"
                  : "Healthy"}
            </span>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span>
              <strong>{info?.poolSize ?? "—"}</strong> tracks
            </span>
            <span className="muted">·</span>
            <span>{info?.tracksPerHour?.toFixed?.(1) ?? "—"} tracks/hr</span>
            <span className="muted">·</span>
            <span>no-repeat cap {info?.noRepeatCap ?? "—"}h</span>
          </div>
          <div className="muted-2" style={{ marginTop: 4 }}>
            Pool size = tracks matching your rules. Tracks/hr estimates playback
            rate. No-repeat cap is the max window the pool can support without
            repeats.
          </div>
          {info?.warning && (
            <div className="warn" style={{ marginTop: 8 }}>
              {info.warning}
            </div>
          )}
          {info?.poolSize === 0 && (
            <div className="warn" style={{ marginTop: 8 }}>
              Pool is empty — broaden your rules in the editor.
            </div>
          )}
          {samples.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="muted" style={{ marginBottom: 4 }}>
                Sample tracks:
              </div>
              <ul className="queue">
                {samples.slice(0, 8).map((t: any, i: number) => (
                  <li key={t.key ?? i}>
                    <span className="idx">{i + 1}</span>
                    <span>
                      {t.title} — {t.artist}
                      {t.album ? ` (${t.album})` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div style={{ marginTop: 8 }}>{arrows}</div>
        </div>
      );
    }

    if (sid === "broadcast") {
      return (
        <div className="card" key="broadcast">
          <div className="between">
            <h3 style={{ margin: 0 }}>Live broadcast</h3>
            <span className="badge warn dot">Radio</span>
          </div>
          <p className="muted" style={{ marginTop: 4 }}>
            Shared timeline — same stream for everyone (web, VLC, Sonos, car).
          </p>
          {streamUrl ? (
            <>
              <div
                className="muted"
                style={{ marginTop: 8, wordBreak: "break-all" }}
              >
                Tune in:{" "}
                <a href={streamUrl} target="_blank" rel="noopener noreferrer">
                  {streamUrl}
                </a>
                {" · "}
                <button
                  className="btn ghost sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(streamUrl);
                    } catch {}
                  }}
                >
                  Copy link
                </button>
                {" · "}
                <Link
                  to={`/stations/${station.id}/player`}
                  className="btn ghost sm"
                >
                  Player page
                </Link>
              </div>
              <audio
                ref={broadcastRef}
                src={liveUrl || streamUrl || undefined}
                controls
                preload="auto"
                style={{ marginTop: 8 }}
                onError={() => setPlayErr("stream failed to load")}
                onPlay={() => setPlayErr("")}
              />
              {playErr && (
                <div className="warn" style={{ marginTop: 8 }}>
                  Playback: {playErr} — click Play to start.
                </div>
              )}
              <div className="row" style={{ marginTop: 10 }}>
                <button
                  onClick={() => {
                    setPlayErr("");
                    broadcastRef.current
                      ?.play()
                      .catch((e: any) =>
                        setPlayErr(e?.message || "play failed"),
                      );
                  }}
                >
                  ▶ Play
                </button>
                <button
                  className="secondary"
                  onClick={() => broadcastRef.current?.pause()}
                >
                  ⏸ Pause
                </button>
                <button
                  className="secondary"
                  onClick={refreshBroadcast}
                  disabled={refreshing}
                >
                  {refreshing ? (
                    <>
                      <span className="spinner" /> Refreshing…
                    </>
                  ) : (
                    "↻ Refresh playlist"
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="muted" style={{ marginTop: 8 }}>
              No stream URL available.
            </div>
          )}
          <div style={{ marginTop: 8 }}>{arrows}</div>
        </div>
      );
    }

    // personal
    return (
      <div className="card" key="personal">
        <div className="between">
          <h3 style={{ margin: 0 }}>Personal</h3>
          <span className="badge accent dot">Endless</span>
        </div>
        <p className="muted" style={{ marginTop: 4 }}>
          Endless, non-repeating timeline just for you.
        </p>
        {tracks.length > 0 ? (
          <>
            <div className="nowplaying-row" style={{ marginTop: 10 }}>
              <div className="artwork">♪</div>
              <div className="nowplaying">
                <div className="title">{tracks[idx]?.title}</div>
                <div className="artist">
                  {tracks[idx]?.artist} — {tracks[idx]?.album}
                  {tracks[idx]?.year ? ` (${tracks[idx].year})` : ""}
                </div>
              </div>
            </div>
            <audio
              ref={audioRef}
              controls
              onEnded={next}
              preload="none"
              onError={() => setPlayErr("personal track failed to load")}
              style={{ marginTop: 8 }}
            />
            {playErr && (
              <div className="warn" style={{ marginTop: 8 }}>
                {playErr}
              </div>
            )}
            <div className="row" style={{ marginTop: 8 }}>
              <button onClick={next}>⏭ Next</button>
              <span className="muted">
                track {idx + 1} of {tracks.length}
              </span>
            </div>
            <h4>Up next</h4>
            <ul className="queue">
              {tracks.slice(idx + 1, idx + 6).map((t, i) => (
                <li key={t.key ?? i}>
                  <span className="idx">{idx + i + 2}</span>
                  <span>
                    {t.title} — {t.artist}
                  </span>
                </li>
              ))}
            </ul>
            {idx + 6 >= tracks.length && (
              <button
                className="btn secondary sm"
                onClick={loadMore}
                style={{ marginTop: 8 }}
              >
                Load more
              </button>
            )}
          </>
        ) : (
          <div className="muted" style={{ marginTop: 8 }}>
            No tracks available for personal playback.
          </div>
        )}
        <div style={{ marginTop: 8 }}>{arrows}</div>
      </div>
    );
  };

  const applicableSections: SectionId[] = [];
  if (isBroadcast) applicableSections.push("broadcast");
  if (isPersonal) applicableSections.push("personal");
  applicableSections.push("pool");
  const order = sectionOrder.length ? sectionOrder : applicableSections;

  return (
    <div>
      <div className="between" style={{ marginBottom: 4 }}>
        <div>
          <h1>{station.name}</h1>
          <p className="muted">{station.description || "No description"}</p>
        </div>
        <div className="row">
          <Link
            to={`/stations/${station.id}/edit`}
            className="btn secondary sm"
          >
            Edit
          </Link>
          <Link to="/" className="btn ghost sm">
            ← Stations
          </Link>
        </div>
      </div>

      <div className="muted-2" style={{ marginBottom: 8 }}>
        Use ↑/↓ in each section's bottom-left to reorder. Your layout is saved
        for this station.
      </div>

      {order.map((sid) => renderSection(sid))}

      {!isBroadcast && !isPersonal && (
        <div className="empty">
          <div className="icon">📻</div>
          <h3>No playback modes enabled</h3>
          <p>Edit the station to enable broadcast or personal mode.</p>
        </div>
      )}
    </div>
  );
}
