import { useState } from "react";
import { api, setToken } from "../api";

export default function Login({ onAuth }: { onAuth: () => void }) {
  const [u, setU] = useState("admin");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await api<{ token: string }>("/api/auth/login", {
        method: "POST", body: JSON.stringify({ username: u, password: p }),
      });
      setToken(r.token);
      onAuth();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <form className="card" onSubmit={submit}>
        <h2>Sign in to OwnFM</h2>
        <label>Username<input value={u} onChange={(e) => setU(e.target.value)} /></label>
        <label>Password<input type="password" value={p} onChange={(e) => setP(e.target.value)} /></label>
        {err && <div className="error">{err}</div>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
