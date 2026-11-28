import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";

interface Station {
  id: string;
  name: string;
  mode: string;
  description: string;
  artwork?: string | null;
}
interface Track {
  key: string;
  title: string;
  artist: string;
  album: string;
  playUrl: string;
  durationSec: number;
  year?: number;
  coverUrl?: string | null;
}
interface PlayerSettings {
  autoplayBroadcast: boolean;
  defaultVolume: number;
  showStreamUrl: boolean;
  theme: string;
  showAlbumArt: boolean;
  showHistory: boolean;
  showTuneInLink: boolean;
  showTrackProgress: boolean;
  showVolumeControls: boolean;
  layout: "horizontal" | "vertical";
  showStationDescription: boolean;
  showPoolTracks: boolean;
  showSearchLinks: boolean;
  albumArtAsBackground: boolean;
  backgroundBlurPx: number;
  backgroundOverlay: number;
  fadeTransition: boolean;
  fadeDurationMs: number;
  showSettingsButton: boolean;
}
interface AppSettings {
  stream: any;
  player: PlayerSettings;
}

export default function Player() {
  const { id } = useParams();
  const [station, setStation] = useState<Station | null>(null);
  const [settings, setSettings] = useState<PlayerSettings | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [samples, setSamples] = useState<any[]>([]);
  const [nowPlaying, setNowPlaying] = useState<any>(null);
  const [playErr, setPlayErr] = useState("");
  const [lastUpdated, setLastUpdated] = useState<number>(Date.now());
  const [displayedTrack, setDisplayedTrack] = useState<any>(null);
  const [fade, setFade] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [panel, setPanel] = useState<PlayerSettings | null>(null);
  const [panelTuneIn, setPanelTuneIn] = useState("");
  const [streamCfg, setStreamCfg] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const audioRef = useRef<HTMLAudioElement>(null);
  const broadcastRef = useRef<HTMLAudioElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);

  const isBroadcast = station?.mode === "broadcast" || station?.mode === "both";
  const isPersonal = station?.mode === "personal" || station?.mode === "both";

  // Clear transient track state when navigating between stations.
  useEffect(() => {
    setNowPlaying(null);
    setDisplayedTrack(null);
    setFade(1);
    setPlayErr("");
    setIdx(0);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const [s, set] = await Promise.all([
          api<Station>(`/api/stations/${id}`),
          api<AppSettings>("/api/settings"),
        ]);
        setStation(s);
        setSettings(set.player);
        setStreamCfg(set.stream);
        if (s.mode === "broadcast" || s.mode === "both") {
          const st = await api<{ url: string; liveUrl?: string }>(
            `/api/stations/${id}/stream`,
          );
          setStreamUrl(st.url);
          setLiveUrl(st.liveUrl || st.url);
          try {
            const np = await api<any>(`/api/stations/${id}/nowplaying`);
            setNowPlaying(np);
            setLastUpdated(Date.now());
          } catch {}
        }
        if (s.mode === "personal" || s.mode === "both") {
          const p = await api<{ tracks: Track[] }>(
            `/api/stations/${id}/personal?n=12`,
          );
          setTracks(p.tracks);
        }
        try {
          const r = await api<any>(`/api/stations/${id}/resolve`, {
            method: "POST",
            body: "{}",
          });
          setSamples(r.sample || []);
        } catch {}
      } catch (e: any) {
        setErr(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (!id || !isBroadcast) return;
    const t = setInterval(async () => {
      try {
        const np = await api<any>(`/api/stations/${id}/nowplaying`);
        setNowPlaying(np);
        setLastUpdated(Date.now());
      } catch {}
    }, 3000);
    return () => clearInterval(t);
  }, [id, isBroadcast]);

  const activeTrack = isBroadcast
    ? (nowPlaying?.track ?? null)
    : (tracks[idx] ?? null);

  // Smoothly crossfade artwork, background and track text together on track changes.
  useEffect(() => {
    if (!activeTrack) {
      setDisplayedTrack(null);
      setFade(1);
      return;
    }
    if (!settings?.fadeTransition) {
      setDisplayedTrack(activeTrack);
      setFade(1);
      return;
    }
    setFade(0);
    const t = setTimeout(
      () => {
        setDisplayedTrack(activeTrack);
        setFade(1);
      },
      Math.max(60, Math.round((settings.fadeDurationMs || 600) / 2)),
    );
    return () => clearTimeout(t);
  }, [activeTrack?.key, settings?.fadeTransition, settings?.fadeDurationMs]);

  const currentTrack: any = displayedTrack ?? activeTrack;

  useEffect(() => {
    const t = currentTrack;
    if (!t || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title || "",
        artist: t.artist || "",
        album: t.album || "",
        artwork: t.coverUrl
          ? [{ src: t.coverUrl, sizes: "512x512", type: "image/jpeg" }]
          : [],
      });
    } catch {}
  }, [currentTrack?.key]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSettings();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen]);

  function closeSettings() {
    setSettingsOpen(false);
    settingsBtnRef.current?.focus();
  }

  useEffect(() => {
    if (broadcastRef.current && settings) {
      broadcastRef.current.volume = settings.defaultVolume;
    }
  }, [settings]);

  useEffect(() => {
    if (audioRef.current && tracks.length && idx < tracks.length) {
      audioRef.current.src = tracks[idx].playUrl;
      audioRef.current.volume = settings?.defaultVolume ?? 1;
      if (!isBroadcast) audioRef.current.play().catch(() => {});
    }
  }, [idx, tracks, isBroadcast, settings]);

  function next() {
    if (idx + 1 < tracks.length) setIdx(idx + 1);
  }

  if (err)
    return (
      <div className="error" style={{ margin: 24 }}>
        {err}
      </div>
    );
  if (loading || !station || !settings) {
    return (
      <div className="center">
        <div
          className="spinner"
          style={{ width: 28, height: 28, borderWidth: 3 }}
        />
        <span className="sr-only">Loading player…</span>
      </div>
    );
  }

  const horizontal = settings.layout === "horizontal";
  const coverUrl: string | null =
    currentTrack?.coverUrl || station.artwork || null;
  const bgUrl = settings.albumArtAsBackground ? coverUrl : null;
  const fadeMs = Math.max(80, settings.fadeDurationMs || 600);
  const fadeStyle: React.CSSProperties = {
    opacity: fade,
    transition: settings.fadeTransition ? `opacity ${fadeMs}ms ease` : "none",
  };
  const trackLabel = currentTrack
    ? `${currentTrack.title}${currentTrack.artist ? ` — ${currentTrack.artist}` : ""}`
    : "No track information yet";

  const searchLinks = currentTrack
    ? [
        {
          label: "Spotify",
          url: `https://open.spotify.com/search/${encodeURIComponent(currentTrack.artist + " " + currentTrack.title)}`,
        },
        {
          label: "YouTube",
          url: `https://www.youtube.com/results?search_query=${encodeURIComponent(currentTrack.artist + " " + currentTrack.title)}`,
        },
        {
          label: "Apple Music",
          url: `https://music.apple.com/search?term=${encodeURIComponent(currentTrack.artist + " " + currentTrack.title)}`,
        },
        {
          label: "Amazon Music",
          url: `https://music.amazon.com/search/${encodeURIComponent(currentTrack.artist + " " + currentTrack.title)}`,
        },
        {
          label: "Deezer",
          url: `https://www.deezer.com/search/${encodeURIComponent(currentTrack.artist + " " + currentTrack.title)}`,
        },
      ]
    : [];

  return (
    <div className="player-page">
      {bgUrl && (
        <div
          className="player-bg"
          aria-hidden="true"
          style={{
            backgroundImage: `url(${bgUrl})`,
            filter: `blur(${settings.backgroundBlurPx ?? 24}px)`,
            ...fadeStyle,
          }}
        />
      )}
      <div
        className="player-scrim"
        aria-hidden="true"
        style={{
          background: `rgba(0,0,0,${settings.backgroundOverlay ?? 0.55})`,
          backdropFilter: bgUrl ? "saturate(1.2)" : "none",
        }}
      />

      <div className="player-shell">
        <div className="player-topbar">
          <Link to={`/stations/${station.id}`} className="btn ghost sm">
            ← Station
          </Link>
          <span className="badge">{station.mode}</span>
        </div>

        <section className="player-main" aria-label={`${station.name} player`}>
          <div
            className={`player-card card ${horizontal ? "layout-horizontal" : "layout-vertical"}`}
          >
            {settings.showAlbumArt && (
              <div className="player-artwork" style={fadeStyle}>
                {coverUrl ? (
                  <img src={coverUrl} alt={`Album artwork for ${trackLabel}`} />
                ) : (
                  <span aria-hidden="true">♪</span>
                )}
              </div>
            )}

            <div className="player-info">
              <div className="badge warn dot player-live-badge">
                {isBroadcast ? "Live broadcast" : "Personal · endless"}
              </div>
              <h1 className="player-station-name">{station.name}</h1>
              {settings.showStationDescription && station.description && (
                <p className="muted player-description">
                  {station.description}
                </p>
              )}

              <div
                className="player-track"
                aria-live="polite"
                aria-atomic="true"
                style={fadeStyle}
              >
                <div className="player-track-title">
                  {currentTrack?.title ?? "Connecting…"}
                </div>
                <div className="player-track-artist muted">
                  {currentTrack
                    ? [
                        currentTrack.artist,
                        currentTrack.album && `— ${currentTrack.album}`,
                        currentTrack.year && `(${currentTrack.year})`,
                      ]
                        .filter(Boolean)
                        .join(" ")
                    : "Waiting for the next track"}
                </div>
              </div>

              {isBroadcast && streamUrl && (
                <div className="player-controls">
                  <audio
                    ref={broadcastRef}
                    src={liveUrl || streamUrl || undefined}
                    controls={settings.showVolumeControls}
                    preload="auto"
                    autoPlay={settings.autoplayBroadcast}
                    aria-label={`${station.name} live stream`}
                    onError={() => setPlayErr("stream failed to load")}
                    onPlay={() => setPlayErr("")}
                  />
                  <div
                    className="warn player-error"
                    role="status"
                    hidden={!playErr}
                  >
                    Playback: {playErr} — click Play to start.
                  </div>
                  {settings.showTrackProgress && (
                    <p className="muted-2 player-progress">
                      Streaming live · shared timeline · updated{" "}
                      {new Date(lastUpdated).toLocaleTimeString()}
                    </p>
                  )}
                  <div className="player-actions row">
                    <button
                      onClick={() => {
                        setPlayErr("");
                        if (!broadcastRef.current) {
                          setPlayErr("audio element not ready");
                          return;
                        }
                        // src is already bound via JSX (frame-aligned proxy); just (re)start playback
                        broadcastRef.current
                          .play()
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
                    {settings.showTuneInLink && settings.showStreamUrl && (
                      <>
                        <a
                          className="btn ghost sm"
                          href={streamUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Tune in (new tab)
                        </a>
                        <button
                          className="ghost sm"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(streamUrl!);
                            } catch {}
                          }}
                        >
                          Copy stream link
                        </button>
                      </>
                    )}
                  </div>
                  {settings.showTuneInLink && settings.showStreamUrl && (
                    <p className="muted player-stream-url">{streamUrl}</p>
                  )}
                </div>
              )}

              {isPersonal && !isBroadcast && tracks.length > 0 && (
                <div className="player-controls">
                  <audio
                    ref={audioRef}
                    controls={settings.showVolumeControls}
                    onEnded={next}
                    preload="none"
                    aria-label={`${station.name} personal tracks`}
                  />
                  {settings.showTrackProgress && (
                    <p className="muted-2 player-progress">
                      track {idx + 1} of {tracks.length}
                    </p>
                  )}
                  <div className="player-actions row">
                    <button onClick={next}>⏭ Next</button>
                    {tracks[idx]?.playUrl && (
                      <button
                        className="ghost sm"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              tracks[idx].playUrl,
                            );
                          } catch {}
                        }}
                      >
                        Copy track link
                      </button>
                    )}
                  </div>
                </div>
              )}

              {settings.showSearchLinks && searchLinks.length > 0 && (
                <div className="player-search row">
                  <span className="muted-2">Search:</span>
                  {searchLinks.map((s) => (
                    <a
                      key={s.label}
                      className="btn ghost sm"
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {s.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          {settings.showPoolTracks && samples.length > 0 && (
            <div className="card player-secondary-card">
              <h2>
                {settings.showHistory
                  ? "Recent / sample tracks"
                  : "Station tracks"}
              </h2>
              <ul className="queue">
                {samples.slice(0, 12).map((t: any, i: number) => (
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

          {isBroadcast && settings.showTuneInLink && streamUrl && (
            <div className="card player-secondary-card">
              <h2>Tune in</h2>
              <p className="muted">
                Open this stream in any player (VLC, Sonos, browser, car).
              </p>
              <a
                className="btn"
                href={streamUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open stream
              </a>
            </div>
          )}
        </section>
      </div>

      {settings.showSettingsButton && (
        <button
          ref={settingsBtnRef}
          className="btn player-settings-btn"
          onClick={() => {
            setPanel(settings);
            setPanelTuneIn(streamCfg?.tuneInBaseUrl ?? "");
            setSettingsOpen(true);
          }}
          aria-label="Open player settings"
          title="Player settings"
        >
          ⚙
        </button>
      )}

      {settingsOpen && panel && (
        <div className="modal-backdrop" onClick={closeSettings}>
          <div
            className="modal settings-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Player settings"
          >
            <div className="between">
              <h3 style={{ margin: 0 }}>Player settings</h3>
              <button
                className="btn ghost sm"
                onClick={closeSettings}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="sp-grid">
              <div className="sp-section">
                <div className="sp-section-title">Appearance</div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Layout</span>
                    <span className="sp-row-hint">
                      How the player header is arranged
                    </span>
                  </div>
                  <select
                    value={panel.layout}
                    onChange={(e) =>
                      setPanel({
                        ...panel,
                        layout: e.target.value as "horizontal" | "vertical",
                      })
                    }
                    style={{ width: 132 }}
                  >
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Album art</span>
                    <span className="sp-row-hint">
                      Artwork shown on the player card
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.showAlbumArt}
                      onChange={(e) =>
                        setPanel({ ...panel, showAlbumArt: e.target.checked })
                      }
                      aria-label="Show album art"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Description</span>
                    <span className="sp-row-hint">
                      Station description text
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.showStationDescription}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          showStationDescription: e.target.checked,
                        })
                      }
                      aria-label="Show station description"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Station tracks</span>
                    <span className="sp-row-hint">List of pool tracks</span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.showPoolTracks}
                      onChange={(e) =>
                        setPanel({ ...panel, showPoolTracks: e.target.checked })
                      }
                      aria-label="Show station tracks"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
              </div>

              <div className="sp-section">
                <div className="sp-section-title">Background</div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Album art background</span>
                    <span className="sp-row-hint">
                      Use current track art as page background
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.albumArtAsBackground}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          albumArtAsBackground: e.target.checked,
                        })
                      }
                      aria-label="Album art as background"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-slider-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Blur</span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                    }}
                  >
                    <input
                      className="sp-range"
                      type="range"
                      min={0}
                      max={60}
                      value={panel.backgroundBlurPx}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          backgroundBlurPx: Number(e.target.value),
                        })
                      }
                      aria-label="Background blur"
                    />
                    <span className="sp-value">{panel.backgroundBlurPx}px</span>
                  </div>
                </div>
                <div className="sp-slider-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Dim</span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                    }}
                  >
                    <input
                      className="sp-range"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={panel.backgroundOverlay}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          backgroundOverlay: Number(e.target.value),
                        })
                      }
                      aria-label="Background dim"
                    />
                    <span className="sp-value">
                      {Math.round(panel.backgroundOverlay * 100)}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="sp-section">
                <div className="sp-section-title">Transitions</div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Fade transitions</span>
                    <span className="sp-row-hint">
                      Smooth crossfade on track change
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.fadeTransition}
                      onChange={(e) =>
                        setPanel({ ...panel, fadeTransition: e.target.checked })
                      }
                      aria-label="Fade transitions"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-slider-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Fade duration</span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                    }}
                  >
                    <input
                      className="sp-range"
                      type="range"
                      min={100}
                      max={2000}
                      step={50}
                      value={panel.fadeDurationMs}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          fadeDurationMs: Number(e.target.value),
                        })
                      }
                      aria-label="Fade duration"
                    />
                    <span className="sp-value">{panel.fadeDurationMs}ms</span>
                  </div>
                </div>
              </div>

              <div className="sp-section">
                <div className="sp-section-title">Links</div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Search links</span>
                    <span className="sp-row-hint">
                      Spotify, YouTube, Apple Music…
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.showSearchLinks}
                      onChange={(e) =>
                        setPanel({
                          ...panel,
                          showSearchLinks: e.target.checked,
                        })
                      }
                      aria-label="Show search links"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Tune-in link</span>
                    <span className="sp-row-hint">
                      Show the open-stream buttons
                    </span>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={panel.showTuneInLink}
                      onChange={(e) =>
                        setPanel({ ...panel, showTuneInLink: e.target.checked })
                      }
                      aria-label="Show tune-in link"
                    />
                    <span className="switch-track">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Tune-in base URL</span>
                    <span className="sp-row-hint">
                      Public address used by tune-in & copy-link buttons. Empty
                      = server default.
                    </span>
                    <input
                      type="url"
                      placeholder="https://radio.example.com:8000"
                      value={panelTuneIn}
                      onChange={(e) => setPanelTuneIn(e.target.value)}
                      style={{ marginTop: 6 }}
                      aria-label="Tune-in base URL"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="sp-footer">
              <Link
                to="/settings"
                className="btn ghost sm"
                target="_blank"
                rel="noreferrer"
              >
                All settings
              </Link>
              <span style={{ flex: 1 }} />
              <button className="btn secondary sm" onClick={closeSettings}>
                Cancel
              </button>
              <button
                className="btn sm"
                onClick={async () => {
                  try {
                    const updated = await api<any>("/api/settings", {
                      method: "PATCH",
                      body: JSON.stringify({
                        player: panel,
                        stream: { tuneInBaseUrl: panelTuneIn },
                      }),
                    });
                    setSettings(updated.player);
                    setStreamCfg(updated.stream);
                    closeSettings();
                  } catch (e: any) {
                    alert(e.message || "Save failed");
                  }
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
