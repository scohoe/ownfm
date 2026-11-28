import { useState } from "react";
import { api, setToken } from "../api";
import { useToast } from "../toast";

export default function Login({ onAuth }: { onAuth: () => void }) {
  const toast = useToast();
  const [u, setU] = useState("admin");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ token: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: u, password: p }),
      });
      setToken(r.token);
      toast.push("Signed in", "success");
      onAuth();
    } catch (e: any) {
      setErr(e.message);
      toast.push(e.message || "Sign in failed", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <form
        className="card"
        onSubmit={submit}
        style={{ width: 360, maxWidth: "100%" }}
      >
        <div style={{ textAlign: "center", marginBottom: 12 }}>
          <div
            className="brand"
            style={{ fontSize: 24, color: "var(--accent)", fontWeight: 700 }}
          >
            OwnFM
          </div>
          <p className="muted" style={{ marginTop: 4 }}>
            Sign in to your radio
          </p>
        </div>
        <label>
          Username
          <input value={u} onChange={(e) => setU(e.target.value)} autoFocus />
        </label>
        <label>
          Password
          <input
            type="password"
            value={p}
            onChange={(e) => setP(e.target.value)}
          />
        </label>
        {err && <div className="error">{err}</div>}
        <button disabled={busy} style={{ width: "100%", marginTop: 8 }}>
          {busy ? (
            <>
              <span className="spinner" /> Signing in…
            </>
          ) : (
            "Sign in"
          )}
        </button>
      </form>
    </div>
  );
}
