import { Routes, Route, NavLink, Navigate, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { api, getToken, setToken } from "./api";

import Connections from "./pages/Connections";
import Stations from "./pages/Stations";
import StationNew from "./pages/StationNew";
import StationDetail from "./pages/StationDetail";
import Resources from "./pages/Resources";
import Login from "./pages/Login";
import ResourceMonitor from "./components/ResourceMonitor";
export default function App() {
  const [openMode, setOpenMode] = useState<boolean | null>(null);
  const [authed, setAuthed] = useState<boolean>(!!getToken());

  useEffect(() => {
    api<{ openMode: boolean }>("/healthz").then((h) => {
      setOpenMode(h.openMode);
      if (h.openMode) setAuthed(true);
    }).catch(() => setOpenMode(false));
  }, []);

  if (openMode === null) {
    return (
      <div className="center">
        <div>
          <div className="spinner" style={{ width: 28, height: 28, borderWidth: 3 }} />
          <div className="muted" style={{ marginTop: 12 }}>Loading OwnFM…</div>
        </div>
      </div>
    );
  }

  if (!openMode && !authed) {
    return <Login onAuth={() => setAuthed(true)} />;
  }

  return (
    <div className="app">
      <a className="sr-only" href="#main-content">Skip to content</a>
      <nav className="nav" aria-label="Primary">
        <div className="brand">OwnFM</div>
        <NavLink to="/" end>Stations</NavLink>
        <NavLink to="/connections">Connections</NavLink>
        <NavLink to="/stations/new">+ New station</NavLink>
        {!openMode && (
          <button className="linkbtn" onClick={() => { setToken(null); setAuthed(false); }}>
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
            style={{ width: "100%", justifyContent: "flex-start", marginTop: 8 }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2.2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2.9-.2 1.9-.4 2.9-.4s2 .1 2.9.4c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z"/>
            </svg>
            GitHub
          </a>
        </div>
      </nav>
      <main className="main" id="main-content">
        <Routes>
          <Route path="/" element={<Stations />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/connections" element={<Connections />} />
          <Route path="/stations/new" element={<StationNew />} />
          <Route path="/stations/:id" element={<StationDetail />} />
          <Route path="/stations/:id/edit" element={<StationNew edit />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
