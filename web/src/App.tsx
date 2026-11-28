import { Routes, Route, NavLink, Navigate, Link } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { api, getToken, setToken } from "./api";

import Connections from "./pages/Connections";
import Stations from "./pages/Stations";
import StationNew from "./pages/StationNew";
import StationDetail from "./pages/StationDetail";
import Player from "./pages/Player";
import Resources from "./pages/Resources";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import ResourceMonitor from "./components/ResourceMonitor";
import { useTheme } from "./theme";
export default function App() {
  const [openMode, setOpenMode] = useState<boolean | null>(null);
  const [authed, setAuthed] = useState<boolean>(!!getToken());
  const [theme, setTheme] = useState<string | undefined>(undefined);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [tunerMotion, setTunerMotion] = useState<"animate" | "mouse" | "off">(
    "animate",
  );
  const tunerRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useTheme(theme);

  useEffect(() => {
    if (location.pathname === "/settings") setSettingsMenuOpen(true);
  }, [location.pathname]);

  useEffect(() => {
    api<{ openMode: boolean }>("/healthz")
      .then((h) => {
        setOpenMode(h.openMode);
        if (h.openMode) setAuthed(true);
      })
      .catch(() => setOpenMode(false));
  }, []);

  // Apply the saved theme app-wide (defaults to Midnight Radio if unavailable).
  useEffect(() => {
    api<{
      player?: { theme?: string; tunerMotion?: "animate" | "mouse" | "off" };
    }>("/api/settings")
      .then((s) => {
        setTheme(s.player?.theme);
        setTunerMotion(s.player?.tunerMotion ?? "animate");
      })
      .catch(() => setTheme(undefined));
  }, [authed, openMode]);

  useEffect(() => {
    const onSettings = (e: Event) => {
      const p = (
        e as CustomEvent<{
          player?: {
            theme?: string;
            tunerMotion?: "animate" | "mouse" | "off";
          };
        }>
      ).detail?.player;
      if (!p) return;
      if (p.tunerMotion) setTunerMotion(p.tunerMotion);
      if (p.theme !== undefined) setTheme(p.theme);
    };
    window.addEventListener("ownfm:settings", onSettings);
    return () => window.removeEventListener("ownfm:settings", onSettings);
  }, []);

  // Optional ambient tuner: eased follow of the mouse X position.
  useEffect(() => {
    if (tunerMotion !== "mouse") return;
    const tuner = tunerRef.current;
    const needle = needleRef.current;
    if (!tuner || !needle) return;
    let raf = 0;
    let current = 0;
    let target = 0;
    const onMove = (e: MouseEvent) => {
      const r = tuner.getBoundingClientRect();
      target = Math.max(0, Math.min(r.width - 4, e.clientX - r.left));
    };
    const tick = () => {
      current += (target - current) * 0.08;
      needle.style.transform = `translate3d(${current}px, 0, 0)`;
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("mousemove", onMove);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
      needle.style.transform = "";
    };
  }, [tunerMotion]);

  if (openMode === null) {
    return (
      <div className="center">
        <div>
          <div
            className="spinner"
            style={{ width: 28, height: 28, borderWidth: 3 }}
          />
          <div className="muted" style={{ marginTop: 12 }}>
            Loading OwnFM…
          </div>
        </div>
      </div>
    );
  }

  if (!openMode && !authed) {
    return <Login onAuth={() => setAuthed(true)} />;
  }

  return (
    <div className={`app tuner-${tunerMotion}`}>
      <div className="app-bg" aria-hidden="true">
        <div className="app-bg__dial" />
        <div className="app-bg__glow" />
        <div className="app-bg__glow two" />
        <div className="app-bg__scan" />
      </div>
      <a className="sr-only" href="#main-content">
        Skip to content
      </a>
      <nav className="nav" aria-label="Primary">
        <div className="brand">OwnFM</div>
        <div className="radio-chrome" aria-hidden="true">
          <span className="onair">
            <span className="onair-dot" />
            ON AIR<span className="onair-sub">24/7</span>
          </span>
          <span className="signal">
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
        </div>
        <NavLink to="/" end>
          Stations
        </NavLink>
        <NavLink to="/connections">Connections</NavLink>
        <div className="nav-settings">
          <NavLink to="/settings" onClick={() => setSettingsMenuOpen(true)}>
            Settings
          </NavLink>
          <button
            className={`nav-toggle ${settingsMenuOpen ? "open" : ""}`}
            onClick={() => setSettingsMenuOpen((o) => !o)}
            aria-expanded={settingsMenuOpen}
            aria-label="Toggle settings sections"
            title="Settings sections"
          >
            <span aria-hidden="true">▾</span>
          </button>
        </div>
        <div className={`nav-submenu ${settingsMenuOpen ? "open" : ""}`}>
          <div className="nav-submenu-inner">
            <Link
              to="/settings#settings-stream-head"
              onClick={() => setSettingsMenuOpen(false)}
            >
              Stream
            </Link>
            <Link
              to="/settings#settings-player-head"
              onClick={() => setSettingsMenuOpen(false)}
            >
              Player page
            </Link>
            <Link
              to="/settings#settings-users-head"
              onClick={() => setSettingsMenuOpen(false)}
            >
              User accounts
            </Link>
          </div>
        </div>
        <NavLink to="/stations/new">+ New station</NavLink>
        {!openMode && (
          <button
            className="linkbtn"
            onClick={() => {
              setToken(null);
              setAuthed(false);
            }}
          >
            Sign out
          </button>
        )}
        <div className="nav-footer">
          <Link to="/resources" className="res-link">
            <ResourceMonitor />
          </Link>
          <div className="muted-2" style={{ marginTop: 8 }}>
            {openMode ? "Open mode" : "Authenticated"}
          </div>
          <a
            href="https://github.com/scohoe/ownfm"
            target="_blank"
            rel="noopener noreferrer"
            className="btn ghost sm"
            style={{
              width: "100%",
              justifyContent: "flex-start",
              marginTop: 8,
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2.2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2.9-.2 1.9-.4 2.9-.4s2 .1 2.9.4c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
            </svg>
            GitHub
          </a>
        </div>
      </nav>
      <main className="main" id="main-content">
        <div className="tuner tuner--page" aria-hidden="true" ref={tunerRef}>
          <div className="tuner-scale" />
          <div className="tuner-needle" ref={needleRef} />
        </div>
        <Routes>
          <Route path="/" element={<Stations />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/connections" element={<Connections />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/stations/new" element={<StationNew />} />
          <Route path="/stations/:id" element={<StationDetail />} />
          <Route path="/stations/:id/player" element={<Player />} />
          <Route path="/stations/:id/edit" element={<StationNew edit />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
