import { useEffect, useState } from "react";
import { api } from "../api";
import { useToast } from "../toast";

interface Connection {
  id: string;
  type: string;
  name: string;
  baseUrl: string;
  libraryIds: string[];
  lastSync: string | null;
}
interface Meta {
  genres: { name: string; songCount: number }[];
  decades: number[];
  playlists: { id: string; name: string; trackCount: number }[];
}
interface TestResult {
  ok: boolean;
  serverVersion?: string;
  error?: string;
}

export default function Connections() {
  const toast = useToast();
  const [conns, setConns] = useState<Connection[]>([]);
  const [form, setForm] = useState({
    type: "subsonic",
    name: "",
    baseUrl: "",
    username: "",
    password: "",
  });
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  const [metaLoading, setMetaLoading] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [plexPin, setPlexPin] = useState<{
    id: number;
    code: string;
    authUrl: string;
  } | null>(null);
  const [plexStatus, setPlexStatus] = useState("");
  const [testResults, setTestResults] = useState<Record<string, TestResult>>(
    {},
  );
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [showForm, setShowForm] = useState(true);

  async function load() {
    try {
      setConns(await api<Connection[]>("/api/connections"));
    } catch (e: any) {
      setErr(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await api("/api/connections", {
        method: "POST",
        body: JSON.stringify({
          type: form.type,
          name: form.name,
          baseUrl: form.baseUrl,
          auth: { username: form.username, password: form.password },
        }),
      });
      setForm({
        type: "subsonic",
        name: "",
        baseUrl: "",
        username: "",
        password: "",
      });
      toast.push("Connection added", "success");
      await load();
    } catch (e: any) {
      setErr(e.message);
      toast.push(e.message || "Add failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function test(id: string) {
    setTesting((t) => ({ ...t, [id]: true }));
    try {
      const r = await api<TestResult>(`/api/connections/${id}/test`, {
        method: "POST",
        body: "{}",
      });
      setTestResults((prev) => ({ ...prev, [id]: r }));
      if (r.ok)
        toast.push(
          `Connection OK${r.serverVersion ? " — " + r.serverVersion : ""}`,
          "success",
        );
      else toast.push(r.error || "Connection failed", "error");
    } catch (e: any) {
      const r = { ok: false, error: e.message };
      setTestResults((prev) => ({ ...prev, [id]: r }));
      toast.push(e.message || "Test failed", "error");
    } finally {
      setTesting((t) => ({ ...t, [id]: false }));
    }
  }

  async function loadMeta(id: string) {
    setMetaLoading((m) => ({ ...m, [id]: true }));
    try {
      const m = await api<Meta>(`/api/connections/${id}/meta`);
      setMeta((prev) => ({ ...prev, [id]: m }));
      toast.push("Library loaded", "success");
    } catch (e: any) {
      toast.push(e.message || "Failed to load library", "error");
    } finally {
      setMetaLoading((m) => ({ ...m, [id]: false }));
    }
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Delete connection "${name}"?`)) return;
    try {
      await api(`/api/connections/${id}`, { method: "DELETE" });
      setConns((prev) => prev.filter((c) => c.id !== id));
      toast.push(`Deleted "${name}"`, "success");
    } catch (e: any) {
      toast.push(e.message || "Delete failed", "error");
    }
  }

  async function connectPlex() {
    setErr("");
    try {
      const pin = await api<{ id: number; code: string; authUrl: string }>(
        "/api/connections/plex/pin",
        { method: "POST", body: "{}" },
      );
      setPlexPin(pin);
      setPlexStatus("Waiting for authorization…");
      const interval = setInterval(async () => {
        try {
          const r = await api<{ claimed: boolean; authToken: string | null }>(
            `/api/connections/plex/pin/${pin.id}`,
          );
          if (r.claimed && r.authToken) {
            clearInterval(interval);
            setPlexPin(null);
            const serverUrl = prompt(
              "Plex token obtained. Enter your Plex server URL (e.g. http://host:32400):",
            );
            if (!serverUrl) {
              setPlexStatus("Cancelled.");
              return;
            }
            const name = prompt("Connection name:", "Plex") || "Plex";
            await api("/api/connections", {
              method: "POST",
              body: JSON.stringify({
                type: "plex",
                name,
                baseUrl: serverUrl,
                auth: { plexToken: r.authToken },
              }),
            });
            setPlexStatus("Connected!");
            toast.push("Plex connected", "success");
            await load();
          }
        } catch (e: any) {
          setPlexStatus("Poll error: " + e.message);
        }
      }, 3000);
    } catch (e: any) {
      setErr(e.message);
      toast.push(e.message, "error");
    }
  }

  const typeLabel = (t: string) => {
    if (t === "subsonic") return "Subsonic / Navidrome";
    if (t === "jellyfin") return "Jellyfin";
    if (t === "plex") return "Plex";
    if (t === "emby") return "Emby";
    return t;
  };

  return (
    <div>
      <div className="between" style={{ marginBottom: 4 }}>
        <div>
          <h1>Connections</h1>
          <p className="muted">
            Connect to your media servers (Subsonic, Jellyfin, Plex, Emby).
          </p>
        </div>
        <button
          className="btn secondary sm"
          onClick={() => setShowForm((s) => !s)}
        >
          {showForm ? "Hide form" : "+ Add connection"}
        </button>
      </div>

      {err && <div className="error">{err}</div>}

      <div className="info" style={{ marginBottom: 12 }}>
        <strong>Tip:</strong> The OwnFM server must reach your media server. Use
        the host's LAN IP or <code>host.docker.internal</code>, not{" "}
        <code>localhost</code>. Use <em>Test</em> to verify, then{" "}
        <em>Load library</em> to browse genres/playlists.
      </div>

      {showForm && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Add media server</h3>
          <form onSubmit={add}>
            <div className="grid-2">
              <label>
                Type
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="subsonic">Subsonic / Navidrome</option>
                  <option value="jellyfin">Jellyfin</option>
                  <option value="plex">Plex (use OAuth below)</option>
                  <option value="emby">Emby</option>
                </select>
              </label>
              <label>
                Name
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  placeholder="My Navidrome"
                />
              </label>
            </div>
            <label>
              Base URL
              <input
                value={form.baseUrl}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                placeholder="http://host:4533"
                required
              />
              <span className="hint">
                Must be reachable from the OwnFM container. Use the host's LAN
                IP or host.docker.internal, not localhost.
              </span>
            </label>
            {form.type !== "plex" && (
              <div className="grid-2">
                <label>
                  Username
                  <input
                    value={form.username}
                    onChange={(e) =>
                      setForm({ ...form, username: e.target.value })
                    }
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                  />
                </label>
              </div>
            )}
            <div className="row" style={{ marginTop: 8 }}>
              <button disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" /> Adding…
                  </>
                ) : (
                  "Add connection"
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Connect Plex account</h3>
        <p className="muted">
          Uses plex.tv PIN flow. After authorizing, you'll be asked for your
          Plex server URL.
        </p>
        <button onClick={connectPlex} disabled={!!plexPin}>
          {plexPin ? "Waiting for authorization…" : "Connect with Plex"}
        </button>
        {plexPin && (
          <div className="meta" style={{ marginTop: 12 }}>
            <div>
              Code: <strong>{plexPin.code}</strong>
            </div>
            <div>
              <a href={plexPin.authUrl} target="_blank" rel="noreferrer">
                Open Plex authorization page
              </a>
            </div>
            <div className="muted">{plexStatus}</div>
          </div>
        )}
        {!plexPin && plexStatus && (
          <div className="muted" style={{ marginTop: 8 }}>
            {plexStatus}
          </div>
        )}
      </div>

      {conns.length === 0 ? (
        <div className="empty">
          <div className="icon">🔌</div>
          <h3>No connections yet</h3>
          <p>Add a media server to start building stations.</p>
        </div>
      ) : (
        <div className="grid">
          {conns.map((c) => {
            const tr = testResults[c.id];
            const m = meta[c.id];
            return (
              <div className="card" key={c.id}>
                <div className="between">
                  <h3 style={{ margin: 0 }}>{c.name}</h3>
                  <span className="badge">{typeLabel(c.type)}</span>
                </div>
                <div
                  className="muted"
                  style={{ marginTop: 4, wordBreak: "break-all" }}
                >
                  {c.baseUrl}
                </div>
                {c.lastSync && (
                  <div className="muted-2" style={{ marginTop: 2 }}>
                    Last sync: {new Date(c.lastSync).toLocaleString()}
                  </div>
                )}

                {tr && (
                  <div style={{ marginTop: 8 }}>
                    {tr.ok ? (
                      <div className="success">
                        ✓ OK {tr.serverVersion ? `— ${tr.serverVersion}` : ""}
                      </div>
                    ) : (
                      <div className="error">✗ {tr.error || "Failed"}</div>
                    )}
                  </div>
                )}

                <div className="row" style={{ marginTop: 10 }}>
                  <button
                    className="sm"
                    onClick={() => test(c.id)}
                    disabled={testing[c.id]}
                  >
                    {testing[c.id] ? (
                      <>
                        <span className="spinner" /> Testing…
                      </>
                    ) : (
                      "Test"
                    )}
                  </button>
                  <button
                    className="secondary sm"
                    onClick={() => loadMeta(c.id)}
                    disabled={metaLoading[c.id]}
                  >
                    {metaLoading[c.id] ? (
                      <>
                        <span className="spinner" /> Loading…
                      </>
                    ) : (
                      "Load library"
                    )}
                  </button>
                  <button
                    className="danger sm"
                    onClick={() => remove(c.id, c.name)}
                  >
                    Delete
                  </button>
                </div>

                {m && (
                  <div
                    className="meta"
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <strong>Genres ({m.genres.length}):</strong>{" "}
                      {m.genres
                        .map((g) => `${g.name} (${g.songCount})`)
                        .join(", ") || "—"}
                    </div>
                    <div>
                      <strong>Decades:</strong> {m.decades.join(", ") || "—"}
                    </div>
                    <div>
                      <strong>Playlists ({m.playlists.length}):</strong>{" "}
                      {m.playlists
                        .map((p) => `${p.name} (${p.trackCount})`)
                        .join(", ") || "—"}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
