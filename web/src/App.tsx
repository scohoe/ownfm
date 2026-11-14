import { Routes, Route, NavLink, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { api, getToken, setToken } from "./api";

import Connections from "./pages/Connections";
import Stations from "./pages/Stations";
import StationNew from "./pages/StationNew";
import StationDetail from "./pages/StationDetail";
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
        <div className="brand">
          <img src="/ownfm.svg" alt="" width={22} height={22} style={{ display: "inline-block", verticalAlign: "middle" }} />
          OwnFM
        </div>
        <NavLink to="/" end>Stations</NavLink>
        <NavLink to="/connections">Connections</NavLink>
        <NavLink to="/stations/new">+ New station</NavLink>
        {!openMode && (
          <button className="linkbtn" onClick={() => { setToken(null); setAuthed(false); }}>
            Sign out
          </button>
        )}
        <div className="nav-footer">
          <ResourceMonitor />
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
            <img src="/ownfm.svg" alt="" width={16} height={16} style={{ opacity: 0.8 }} />
            GitHub
          </a>
        </div>
      </nav>
      <main className="main" id="main-content">
        <Routes>
          <Route path="/" element={<Stations />} />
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
