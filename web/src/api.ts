export const API_BASE = "";

export function getToken(): string | null {
  return localStorage.getItem("ownfm_token");
}
export function setToken(t: string | null) {
  if (t) localStorage.setItem("ownfm_token", t);
  else localStorage.removeItem("ownfm_token");
}

export async function api<T = any>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as any) };
  if (init.body) headers["Content-Type"] = "application/json";
  const t = getToken();
  if (t) headers["Authorization"] = `Bearer ${t}`;
  const res = await fetch(API_BASE + path, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = (data && (data.error?.message || data.error)) || res.statusText;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return data as T;
}
