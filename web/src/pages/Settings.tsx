import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../toast";
import { THEMES, applyTheme } from "../theme";

interface StreamQuality {
  bitrateKbps: number;
  sampleRate: number;
  channels: number;
  format: string;
  tuneInBaseUrl: string;
}
interface PlayerOpts {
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
  tunerMotion: "animate" | "mouse" | "off";
}
interface AppSettings {
  stream: StreamQuality;
  player: PlayerOpts;
}
interface User {
  id: string;
  username: string;
  role: string;
  createdAt: string;
}

export default function Settings() {
  const toast = useToast();
  const location = useLocation();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // stream form
  const [bitrate, setBitrate] = useState(192);
  const [sampleRate, setSampleRate] = useState(44100);
  const [channels, setChannels] = useState(2);
  const [tuneInBaseUrl, setTuneInBaseUrl] = useState("");

  // player form
  const [autoplay, setAutoplay] = useState(true);
  const [volume, setVolume] = useState(1);
  const [showUrl, setShowUrl] = useState(true);
  const [theme, setTheme] = useState("system");
  const [showAlbumArt, setShowAlbumArt] = useState(true);
  const [showHistory, setShowHistory] = useState(true);
  const [showTuneInLink, setShowTuneInLink] = useState(true);
  const [showTrackProgress, setShowTrackProgress] = useState(true);
  const [showVolumeControls, setShowVolumeControls] = useState(true);
  const [layout, setLayout] = useState<"horizontal" | "vertical">("horizontal");
  const [showStationDescription, setShowStationDescription] = useState(true);
  const [showPoolTracks, setShowPoolTracks] = useState(true);
  const [showSearchLinks, setShowSearchLinks] = useState(true);
  const [albumArtAsBackground, setAlbumArtAsBackground] = useState(true);
  const [backgroundBlurPx, setBackgroundBlurPx] = useState(24);
  const [backgroundOverlay, setBackgroundOverlay] = useState(0.55);
  const [fadeTransition, setFadeTransition] = useState(true);
  const [fadeDurationMs, setFadeDurationMs] = useState(600);
  const [showSettingsButton, setShowSettingsButton] = useState(true);
  const [tunerMotion, setTunerMotion] = useState<"animate" | "mouse" | "off">(
    "animate",
  );

  // new user form
  const [newUser, setNewUser] = useState({
    username: "",
    password: "",
    role: "user",
  });

  async function load() {
    try {
      const s = await api<AppSettings>("/api/settings");
      setSettings(s);
      setBitrate(s.stream.bitrateKbps);
      setSampleRate(s.stream.sampleRate);
      setChannels(s.stream.channels);
      setTuneInBaseUrl(s.stream.tuneInBaseUrl ?? "");
      setAutoplay(s.player.autoplayBroadcast);
      setVolume(s.player.defaultVolume);
      setShowUrl(s.player.showStreamUrl);
      setTheme(s.player.theme);
      applyTheme(s.player.theme);
      setShowAlbumArt(s.player.showAlbumArt);
      setShowHistory(s.player.showHistory);
      setShowTuneInLink(s.player.showTuneInLink);
      setShowTrackProgress(s.player.showTrackProgress);
      setShowVolumeControls(s.player.showVolumeControls);
      setLayout(s.player.layout);
      setShowStationDescription(s.player.showStationDescription);
      setShowPoolTracks(s.player.showPoolTracks);
      setShowSearchLinks(s.player.showSearchLinks);
      setAlbumArtAsBackground(s.player.albumArtAsBackground);
      setBackgroundBlurPx(s.player.backgroundBlurPx);
      setBackgroundOverlay(s.player.backgroundOverlay);
      setFadeTransition(s.player.fadeTransition);
      setFadeDurationMs(s.player.fadeDurationMs);
      setShowSettingsButton(s.player.showSettingsButton);
      setTunerMotion(s.player.tunerMotion ?? "animate");
    } catch (e: any) {
      setErr(e.message);
    }
    try {
      setUsers(await api<User[]>("/api/users"));
    } catch {}
  }
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el)
      requestAnimationFrame(() =>
        el.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  }, [location.hash]);

  async function saveStream(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          stream: { bitrateKbps: bitrate, sampleRate, channels, tuneInBaseUrl },
        }),
      });
      toast.push("Stream quality saved", "success");
      await load();
    } catch (e: any) {
      toast.push(e.message || "Save failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function savePlayer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          player: {
            autoplayBroadcast: autoplay,
            defaultVolume: volume,
            showStreamUrl: showUrl,
            theme,
            showAlbumArt,
            showHistory,
            showTuneInLink,
            showTrackProgress,
            showVolumeControls,
            layout,
            showStationDescription,
            showPoolTracks,
            showSearchLinks,
            albumArtAsBackground,
            backgroundBlurPx,
            backgroundOverlay,
            fadeTransition,
            fadeDurationMs,
            showSettingsButton,
            tunerMotion,
          },
        }),
      });
      window.dispatchEvent(
        new CustomEvent("ownfm:settings", { detail: updated }),
      );
      toast.push("Player options saved", "success");
      await load();
    } catch (e: any) {
      toast.push(e.message || "Save failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function resetSettings() {
    if (!confirm("Reset all settings to defaults?")) return;
    try {
      const updated = await api<AppSettings>("/api/settings/reset", {
        method: "POST",
        body: "{}",
      });
      window.dispatchEvent(
        new CustomEvent("ownfm:settings", { detail: updated }),
      );
      toast.push("Settings reset", "success");
      await load();
    } catch (e: any) {
      toast.push(e.message || "Reset failed", "error");
    }
  }

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      toast.push("User created", "success");
      setNewUser({ username: "", password: "", role: "user" });
      await load();
    } catch (e: any) {
      toast.push(e.message || "Create failed", "error");
    }
  }

  async function removeUser(id: string, username: string) {
    if (!confirm(`Delete user "${username}"?`)) return;
    try {
      await api(`/api/users/${id}`, { method: "DELETE" });
      toast.push("User deleted", "success");
      await load();
    } catch (e: any) {
      toast.push(e.message || "Delete failed", "error");
    }
  }

  async function resetPassword(id: string, username: string) {
    const pw = prompt(`New password for ${username} (min 8 chars):`);
    if (!pw) return;
    try {
      await api(`/api/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ password: pw }),
      });
      toast.push("Password updated", "success");
    } catch (e: any) {
      toast.push(e.message || "Update failed", "error");
    }
  }

  const sectionTitle = (
    icon: string,
    title: string,
    hint: string,
    id: string,
  ) => (
    <div className="settings-head" id={id}>
      <div className="settings-icon" aria-hidden="true">
        {icon}
      </div>
      <div>
        <h2 style={{ margin: 0, fontSize: "var(--fs-lg)" }}>{title}</h2>
        <p className="muted" style={{ margin: "2px 0 0" }}>
          {hint}
        </p>
      </div>
    </div>
  );

  // Warn when the tune-in base points at the web app itself: browsers would hit
  // the SPA catch-all and "redirect back to base" instead of playing the stream.
  const tuneInLooksLikeApp = (() => {
    const v = tuneInBaseUrl.trim().replace(/\/+$/, "");
    if (!v) return false;
    try {
      return new URL(v).origin === window.location.origin;
    } catch {
      return false;
    }
  })();

  // Whole row is a <label> so the text is the checkbox's accessible name.
  const toggleRow = (
    name: string,
    hint: string,
    checked: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <label className="sp-row">
      <span className="sp-row-label">
        <span className="sp-row-name">{name}</span>
        <span className="sp-row-hint">{hint}</span>
      </span>
      <span className="switch">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="switch-track">
          <span className="switch-thumb" />
        </span>
      </span>
    </label>
  );

  const sliderRow = (
    name: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (v: number) => void,
    display: string,
    valuetext: string,
  ) => (
    <label className="sp-slider-row">
      <span className="sp-row-label">
        <span className="sp-row-name">{name}</span>
      </span>
      <span
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}
      >
        <input
          className="sp-range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={valuetext}
        />
        <span className="sp-value" aria-hidden="true">
          {display}
        </span>
      </span>
    </label>
  );

  return (
    <div className="settings-page">
      <div className="between" style={{ marginBottom: 4 }}>
        <div>
          <h1>Settings</h1>
          <p className="muted">
            Stream quality, player page options, and user accounts.
          </p>
        </div>
        <button className="btn secondary sm" onClick={resetSettings}>
          Reset to defaults
        </button>
      </div>
      {err && (
        <div className="error" role="alert">
          {err}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gap: "var(--space-4)",
          marginTop: "var(--space-4)",
        }}
      >
        <div className="card">
          {sectionTitle(
            "🎚️",
            "Stream",
            "Broadcast quality and public tune-in links.",
            "settings-stream-head",
          )}
          <form onSubmit={saveStream} aria-labelledby="settings-stream-head">
            <div className="sp-grid">
              <section
                className="sp-section"
                aria-labelledby="sp-stream-quality-title"
              >
                <div className="sp-section-title" id="sp-stream-quality-title">
                  Quality
                </div>
                <div className="grid-2">
                  <label>
                    Bitrate
                    <select
                      value={bitrate}
                      onChange={(e) => setBitrate(Number(e.target.value))}
                    >
                      {[96, 128, 160, 192, 256, 320].map((b) => (
                        <option key={b} value={b}>
                          {b} kbps
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Sample rate
                    <select
                      value={sampleRate}
                      onChange={(e) => setSampleRate(Number(e.target.value))}
                    >
                      {[22050, 32000, 44100, 48000].map((s) => (
                        <option key={s} value={s}>
                          {s} Hz
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Channels
                    <select
                      value={channels}
                      onChange={(e) => setChannels(Number(e.target.value))}
                    >
                      <option value={1}>Mono</option>
                      <option value={2}>Stereo</option>
                    </select>
                  </label>
                </div>
                <p
                  className="muted-2"
                  style={{ margin: "10px 0 0", fontSize: 12 }}
                >
                  Applies to Icecast/Liquidsoap mounts. Takes effect on next
                  regenerate.
                </p>
              </section>

              <section
                className="sp-section"
                aria-labelledby="sp-stream-links-title"
              >
                <div className="sp-section-title" id="sp-stream-links-title">
                  Links
                </div>
                <label>
                  Tune-in base URL
                  <input
                    type="url"
                    placeholder="http://192.168.1.75:8000"
                    value={tuneInBaseUrl}
                    onChange={(e) => setTuneInBaseUrl(e.target.value)}
                  />
                  <span className="hint">
                    Public address of the Icecast stream server (usually port
                    8000), not the web app. Used by Tune in / Copy stream links
                    and M3U export. Empty = server default (ICECAST_PUBLIC_URL).
                  </span>
                </label>
                {tuneInLooksLikeApp && (
                  <div className="warn" role="alert">
                    This looks like the web app's own address. Tune-in links
                    must point at Icecast (typically the same host on port
                    8000), otherwise they bounce back to the app instead of
                    playing the stream.
                  </div>
                )}
                <p className="muted-2" style={{ margin: "6px 0 0" }}>
                  Links will look like:{" "}
                  <span className="kbd">
                    {tuneInBaseUrl.trim().replace(/\/+$/, "") ||
                      "http://…:8000"}
                    /&lt;station&gt;.mp3
                  </span>
                </p>
              </section>
            </div>

            <div className="sp-footer">
              <button disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" /> Saving…
                  </>
                ) : (
                  "Save stream settings"
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          {sectionTitle(
            "🎛️",
            "Player page",
            "Defaults for the built-in web player.",
            "settings-player-head",
          )}
          <form onSubmit={savePlayer} aria-labelledby="settings-player-head">
            <div className="sp-grid">
              <section
                className="sp-section"
                aria-labelledby="sp-playback-title"
              >
                <div className="sp-section-title" id="sp-playback-title">
                  Playback
                </div>
                {toggleRow(
                  "Auto-play broadcast",
                  "Start the live stream when the page opens",
                  autoplay,
                  setAutoplay,
                )}
                {sliderRow(
                  "Default volume",
                  volume,
                  0,
                  1,
                  0.05,
                  setVolume,
                  `${Math.round(volume * 100)}%`,
                  `${Math.round(volume * 100)} percent`,
                )}
                {toggleRow(
                  "Volume controls",
                  "Native audio controls on the player",
                  showVolumeControls,
                  setShowVolumeControls,
                )}
                {toggleRow(
                  "Track progress",
                  "Show progress/position hints",
                  showTrackProgress,
                  setShowTrackProgress,
                )}
              </section>

              <section
                className="sp-section"
                aria-labelledby="sp-appearance-title"
              >
                <div className="sp-section-title" id="sp-appearance-title">
                  Appearance
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Layout</span>
                    <span className="sp-row-hint">Header arrangement</span>
                  </div>
                  <select
                    value={layout}
                    onChange={(e) =>
                      setLayout(e.target.value as "horizontal" | "vertical")
                    }
                    style={{ minWidth: 120 }}
                    aria-label="Player page layout"
                  >
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </div>
                <div className="sp-row theme-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Theme</span>
                    <span className="sp-row-hint">
                      Overall look — Midnight Radio is the default
                    </span>
                  </div>
                  <div className="theme-grid" role="group" aria-label="Theme">
                    {THEMES.map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        className={`theme-swatch ${theme === t.id ? "active" : ""}`}
                        title={t.hint}
                        aria-pressed={theme === t.id}
                        onClick={() => {
                          setTheme(t.id);
                          applyTheme(t.id);
                        }}
                      >
                        <span
                          className="theme-swatch-preview"
                          style={{
                            background: `linear-gradient(135deg, ${t.swatch[0]} 0 26%, ${t.swatch[1]} 26% 100%)`,
                          }}
                        />
                        <span className="theme-swatch-name">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {toggleRow(
                  "Album art",
                  "Artwork next to now-playing",
                  showAlbumArt,
                  setShowAlbumArt,
                )}
                {toggleRow(
                  "Description",
                  "Station description text",
                  showStationDescription,
                  setShowStationDescription,
                )}
                {toggleRow(
                  "Station tracks",
                  "Pool track list on the player",
                  showPoolTracks,
                  setShowPoolTracks,
                )}
                {toggleRow(
                  "History",
                  "Label the track list as recent history",
                  showHistory,
                  setShowHistory,
                )}
              </section>

              <section
                className="sp-section"
                aria-labelledby="sp-background-title"
              >
                <div className="sp-section-title" id="sp-background-title">
                  Background
                </div>
                {toggleRow(
                  "Album art background",
                  "Current track art as page background",
                  albumArtAsBackground,
                  setAlbumArtAsBackground,
                )}
                {sliderRow(
                  "Blur",
                  backgroundBlurPx,
                  0,
                  60,
                  1,
                  setBackgroundBlurPx,
                  `${backgroundBlurPx}px`,
                  `${backgroundBlurPx} pixels`,
                )}
                {sliderRow(
                  "Dim",
                  backgroundOverlay,
                  0,
                  1,
                  0.05,
                  setBackgroundOverlay,
                  `${Math.round(backgroundOverlay * 100)}%`,
                  `${Math.round(backgroundOverlay * 100)} percent`,
                )}
              </section>

              <section
                className="sp-section"
                aria-labelledby="sp-transitions-title"
              >
                <div className="sp-section-title" id="sp-transitions-title">
                  Transitions
                </div>
                {toggleRow(
                  "Fade transitions",
                  "Smooth crossfade on track change",
                  fadeTransition,
                  setFadeTransition,
                )}
                {sliderRow(
                  "Fade duration",
                  fadeDurationMs,
                  100,
                  2000,
                  50,
                  setFadeDurationMs,
                  `${fadeDurationMs}ms`,
                  `${fadeDurationMs} milliseconds`,
                )}
              </section>

              <section
                className="sp-section"
                aria-labelledby="sp-ambience-title"
              >
                <div className="sp-section-title" id="sp-ambience-title">
                  Ambience
                </div>
                <div className="sp-row">
                  <div className="sp-row-label">
                    <span className="sp-row-name">Tuner bar motion</span>
                    <span className="sp-row-hint">
                      Background dial needle behavior
                    </span>
                  </div>
                  <select
                    value={tunerMotion}
                    onChange={(e) =>
                      setTunerMotion(
                        e.target.value as "animate" | "mouse" | "off",
                      )
                    }
                    style={{ minWidth: 150 }}
                    aria-label="Tuner bar motion"
                  >
                    <option value="animate">Animated dial</option>
                    <option value="mouse">Follow mouse</option>
                    <option value="off">Off</option>
                  </select>
                </div>
                <p className="muted-2" style={{ margin: "6px 0 0" }}>
                  Follow mouse eases the needle toward your cursor on the X
                  axis, trailing slightly behind it.
                </p>
              </section>

              <section className="sp-section" aria-labelledby="sp-links-title">
                <div className="sp-section-title" id="sp-links-title">
                  Links & controls
                </div>
                {toggleRow(
                  "Tune-in link",
                  "Open-stream buttons on the player",
                  showTuneInLink,
                  setShowTuneInLink,
                )}
                {toggleRow(
                  "Stream URL",
                  "Show the raw stream address",
                  showUrl,
                  setShowUrl,
                )}
                {toggleRow(
                  "Search links",
                  "Spotify, YouTube, Apple Music…",
                  showSearchLinks,
                  setShowSearchLinks,
                )}
                {toggleRow(
                  "Settings button",
                  "Floating ⚙ on the player page",
                  showSettingsButton,
                  setShowSettingsButton,
                )}
              </section>
            </div>

            <div className="sp-footer">
              <button disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" /> Saving…
                  </>
                ) : (
                  "Save player options"
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          {sectionTitle(
            "👤",
            "User accounts",
            "Passwords are stored hashed (scrypt). Minimum 8 characters.",
            "settings-users-head",
          )}
          <form
            onSubmit={addUser}
            className="grid-2"
            style={{ marginTop: 12, marginBottom: 16 }}
            aria-label="Create user"
          >
            <label>
              Username
              <input
                value={newUser.username}
                onChange={(e) =>
                  setNewUser({ ...newUser, username: e.target.value })
                }
                required
                placeholder="jane"
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={newUser.password}
                onChange={(e) =>
                  setNewUser({ ...newUser, password: e.target.value })
                }
                required
                minLength={8}
                placeholder="min 8 characters"
                autoComplete="new-password"
              />
            </label>
            <label>
              Role
              <select
                value={newUser.role}
                onChange={(e) =>
                  setNewUser({ ...newUser, role: e.target.value })
                }
                aria-label="New user role"
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <div className="row" style={{ alignItems: "end" }}>
              <button type="submit">Create user</button>
            </div>
          </form>

          {users.length === 0 ? (
            <div className="empty" style={{ padding: 16 }}>
              <div className="icon" aria-hidden="true">
                👤
              </div>
              <h3>No user accounts yet</h3>
              <p className="muted">
                Open mode may be active. Create an account to require sign-in.
              </p>
            </div>
          ) : (
            <div className="grid">
              {users.map((u) => (
                <div className="card" key={u.id}>
                  <div className="between">
                    <div
                      className="sp-row-label"
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <div className="settings-icon sm" aria-hidden="true">
                        {u.username.slice(0, 1).toUpperCase()}
                      </div>
                      <span className="sp-row-name" style={{ fontSize: 15 }}>
                        {u.username}
                      </span>
                    </div>
                    <span
                      className={`badge ${u.role === "admin" ? "accent" : "muted"}`}
                    >
                      {u.role}
                    </span>
                  </div>
                  <div className="muted-2" style={{ marginTop: 6 }}>
                    Created {new Date(u.createdAt).toLocaleString()}
                  </div>
                  <div className="row" style={{ marginTop: 10 }}>
                    <button
                      className="sm secondary"
                      onClick={() => resetPassword(u.id, u.username)}
                      aria-label={`Reset password for ${u.username}`}
                    >
                      Reset password
                    </button>
                    <button
                      className="danger sm"
                      onClick={() => removeUser(u.id, u.username)}
                      aria-label={`Delete user ${u.username}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
