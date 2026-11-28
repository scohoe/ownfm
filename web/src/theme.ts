import { useEffect } from "react";

export type ThemeId = "radio" | "neon" | "dawn" | "light" | "dark" | "system";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  hint: string;
  /** [accent, background] — used for the swatch preview. */
  swatch: [string, string];
}

export const THEMES: ThemeOption[] = [
  {
    id: "radio",
    label: "Midnight Radio",
    hint: "Warm dial glow on deep navy — the classic radio feel",
    swatch: ["#ffb454", "#0a0d16"],
  },
  {
    id: "neon",
    label: "After Hours",
    hint: "Neon magenta and cyan for late-night listening",
    swatch: ["#e879f9", "#08060f"],
  },
  {
    id: "dawn",
    label: "Morning Drive",
    hint: "Warm sunrise tones for a bright start",
    swatch: ["#d97706", "#f7f1e7"],
  },
  {
    id: "light",
    label: "Daylight",
    hint: "Clean, high-contrast light interface",
    swatch: ["#3b6fe0", "#f4f6fa"],
  },
  {
    id: "dark",
    label: "Studio Dark",
    hint: "Neutral dark interface",
    swatch: ["#4f8cff", "#0b0d12"],
  },
  {
    id: "system",
    label: "System",
    hint: "Follow your device light/dark setting",
    swatch: ["#9aa0a6", "#1c1c1e"],
  },
];

export const DEFAULT_THEME: ThemeId = "radio";

const DARK_THEMES: ThemeId[] = ["radio", "neon", "dark"];

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEMES.some((t) => t.id === value);
}

/** Resolve a theme id (including `system`) and apply it to the document root. */
export function applyTheme(value: unknown): void {
  const theme: ThemeId = isThemeId(value) ? value : DEFAULT_THEME;
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved =
    theme === "system" ? (prefersDark ? "dark" : "light") : theme;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.style.colorScheme = DARK_THEMES.includes(resolved as ThemeId)
    ? "dark"
    : "light";
}

/** Apply a theme and follow OS changes when the theme is `system`. */
export function useTheme(value: unknown): void {
  useEffect(() => {
    applyTheme(value);
    if (value !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [value]);
}
