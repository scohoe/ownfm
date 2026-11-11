import { useEffect, useState } from "react";
import { api } from "../api";

interface Connection {
  id: string; type: string; name: string; baseUrl: string; libraryIds: string[]; lastSync: string | null;
}
interface Meta { genres: { name: string; songCount: number }[]; decades: number[]; playlists: { id: string; name: string; trackCount: number }[] }

export default function Connections() {
  const [conns, setConns] = useState<Connection[]>([]);
  const [form, setForm] = useState({ type: "subsonic", name: "", baseUrl: "", username: "", password: "" });
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  const [err, setErr] = useState("");

  async function load() {
    setConns(await api<Connection[]>("/api/connections"));
  }
  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api("/api/connections", {
        method: "POST",
        body: JSON.stringify({
          type: form.type, name: form.name, baseUrl: form.baseUrl,
          auth: { username: form.username, password: form.password },
        }),
      });
      setForm({ type: "subsonic", name: "", baseUrl: "", username: "", password: "" });
      await load();
    } catch (e: any) { setErr(e.message); }
  }

  async function test(id: string) {
    const r = await api<{ ok: boolean; serverVersion?: string; error?: string }>(`/api/connections/${id}/test`, { method: "POST", body: "{}" });
    alert(r.ok ? `OK ${r.serverVersion ?? ""}` : `FAIL: ${r.error}`);
  }
  async function loadMeta(id: string) {
    const m = await api<Meta>(`/api/connections/${id}/meta`);
    setMeta((prev) => ({ ...prev, [id]: m }));
  }
  async function remove(id: string) {
    if (!confirm("Delete connection?")) return;
    await api(`/api/connections/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div>
      <h1>Connections</h1>
      {err && <div className="error">{err}</div>}
      <form className="card" onSubmit={add}>
        <h3>Add media server</h3>
        <label>Type
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="subsonic">Subsonic / Navidrome</option>
            <option value="jellyfin">Jellyfin (M4)</option>
            <option value="plex">Plex (M4)</option>
            <option value="emby">Emby (M7)</option>
          </select>
        </label>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Base URL<input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="http://host:4533" required /></label>
        <label>Username<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
        <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <button>Add</button>
      </form>

      <div className="grid">
        {conns.map((c) => (
          <div className="card" key={c.id}>
            <h3>{c.name} <span className="badge">{c.type}</span></h3>
            <div className="muted">{c.baseUrl}</div>
            <div className="row">
              <button onClick={() => test(c.id)}>Test</button>
              <button onClick={() => loadMeta(c.id)}>Load library</button>
              <button onClick={() => remove(c.id)} className="danger">Delete</button>
            </div>
            {meta[c.id] && (
              <div className="meta">
                <div><strong>Genres:</strong> {meta[c.id].genres.map((g) => `${g.name} (${g.songCount})`).join(", ") || "—"}</div>
                <div><strong>Decades:</strong> {meta[c.id].decades.join(", ") || "—"}</div>
                <div><strong>Playlists:</strong> {meta[c.id].playlists.map((p) => p.name).join(", ") || "—"}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
