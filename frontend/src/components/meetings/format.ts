// Small helpers to show times, durations and money the same way everywhere.

const pad = (n: number) => String(n).padStart(2, "0");

// 754000 -> "12:34", 4354000 -> "1:12:34"
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// 2520000 -> "42 min", 5400000 -> "1 h 30 min"
export function duration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return ms > 0 ? "Under 1 min" : "Not recorded";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY = 86400000;

function daysAgo(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY);
}

export function time(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// "Today, 9:14", "Yesterday, 16:02", "Mon 7 Dec, 9:00", "7 Dec 2025"
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const ago = daysAgo(iso, now);
  if (ago === 0) return `Today, ${time(iso)}`;
  if (ago === 1) return `Yesterday, ${time(iso)}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const day = d.toLocaleDateString(undefined, { weekday: sameYear ? "short" : undefined, day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
  return sameYear ? `${day}, ${time(iso)}` : day;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// The sidebar groups: Today, Yesterday, Previous 7 days, then one group per month
export function group(iso: string, now = new Date()): string {
  const ago = daysAgo(iso, now);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7) return "Previous 7 days";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export function relative(iso: string, now = new Date()): string {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export function daysLeft(iso: string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY));
}

// Costs are small, so show cents with enough digits to mean something
export function money(usd: number): string {
  if (usd === 0) return "$0";
  if (usd < 0.01) return "under $0.01";
  return `$${usd.toFixed(2)}`;
}

const LANGUAGES: Record<string, string> = { en: "English", id: "Indonesian" };
export const languageName = (code: string) => LANGUAGES[code] ?? code.toUpperCase();
