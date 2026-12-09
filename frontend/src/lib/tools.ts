// Calls to api.arrazy.com from the /tools pages. The login is an HttpOnly cookie for
// api.arrazy.com, so it has to be sent on every call.
import { SITE } from "../config";

export const api = (path: string, init?: RequestInit) => fetch(SITE.api + path, { credentials: "include", ...init });

export type ToolsUser = { id: string; email: string };

declare global {
  interface Window {
    toolsUser?: ToolsUser;
  }
}

// Runs `callback` once the Tools layout knows who is logged in. Safe to call before or after
// that happens, so a React island that loads late still gets the user.
export function onLogin(callback: (user: ToolsUser) => void): void {
  if (window.toolsUser) return callback(window.toolsUser);
  document.addEventListener("tools:login", () => callback(window.toolsUser!), { once: true });
}

export async function logout(): Promise<void> {
  await api("/auth/logout", { method: "POST" }).catch(() => {});
  location.reload();
}

// ---------- theme, for tools in "app" mode ----------

export type ThemeChoice = "system" | "light" | "dark";
const THEME_KEY = "tools-theme";

export function getTheme(): ThemeChoice {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function setTheme(choice: ThemeChoice): void {
  localStorage.setItem(THEME_KEY, choice);
  applyTheme();
}

// Sets data-theme on <html> to "light" or "dark". The same logic runs inline in Tools.astro
// before the page paints, so there is no flash of the wrong colours.
export function applyTheme(): void {
  const choice = getTheme();
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1b1918" : "#ffffff");
}
