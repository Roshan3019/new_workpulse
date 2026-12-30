import { addDays, format, parseISO } from "date-fns";

export const TZ = "Asia/Kolkata";
export const STEP_MINUTES = 15;
export const IST_OFFSET_MIN = 330; // +05:30

const partsCache = new Map<string, Intl.DateTimeFormat>();
function fmt(cacheKey: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let f = partsCache.get(cacheKey);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...options }); partsCache.set(cacheKey, f); }
  return f;
}
export function parse(s: string): Date { return parseISO(s); }
export function toISO(d: Date): string { return d.toISOString(); }
export function nowISO(): string { return new Date().toISOString(); }

export function formatTime(iso: string): string {
  return fmt("time", { hour: "numeric", minute: "2-digit", hour12: true }).format(parseISO(iso));
}
export function formatDateShort(iso: string): string {
  return fmt("dateShort", { weekday: "short", day: "numeric", month: "short" }).format(parseISO(iso));
}
export function formatDateLong(iso: string): string {
  return fmt("dateLong", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(parseISO(iso));
}
export function formatRange(startIso: string, endIso: string): string { return `${formatTime(startIso)}–${formatTime(endIso)}`; }

/** Minutes since local midnight for an ISO instant (workspace tz). */
export function minutesSinceMidnight(iso: string): number {
  const p = fmt("md", { hour: "2-digit", minute: "2-digit", hour12: false, hourCycle: "h23" }).formatToParts(parseISO(iso));
  const h = Number(p.find((x) => x.type === "hour")?.value ?? "0");
  const m = Number(p.find((x) => x.type === "minute")?.value ?? "0");
  return (h % 24) * 60 + m;
}

/** Local calendar date YYYY-MM-DD in workspace tz. */
export function localDateKey(iso: string): string {
  const p = fmt("key", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(parseISO(iso));
  const y = p.find((x) => x.type === "year")?.value ?? "0";
  const mo = p.find((x) => x.type === "month")?.value ?? "0";
  const d = p.find((x) => x.type === "day")?.value ?? "0";
  return `${y}-${mo}-${d}`;
}
export function todayKey(now = new Date()): string { return localDateKey(now.toISOString()); }
export function dayKeyOf(iso: string): string { return localDateKey(iso); }

/** Interpret YYYY-MM-DD as a workspace-tz date -> Date at local noon (safe anchor). */
export function dateAnchor(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 6, 30));
}

/** Interpret YYYY-MM-DD + HH:mm as workspace-tz wall time -> ISO instant. */
export function wallToISO(dateKey: string, hhmm: string): string {
  const [h, mi] = hhmm.split(":").map(Number);
  const [y, m, d] = dateKey.split("-").map(Number);
  const total = h * 60 + mi - IST_OFFSET_MIN;
  const days = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  return new Date(Date.UTC(y, m - 1, d + days, 0, rem)).toISOString();
}

/** Convert workspace-tz wall minutes on a given date to an ISO instant. */
export function minutesToISO(dateKey: string, minutes: number): string {
  const dayStart = dateAnchor(dateKey).getTime() - 12 * 60 * 60 * 1000;
  return new Date(dayStart + minutes * 60 * 1000).toISOString();
}
/** Minutes -> ISO, where minutes are workspace-tz wall minutes on dateKey. */
export function wallMinutesToISO(dateKey: string, minutes: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const total = minutes - IST_OFFSET_MIN;
  const days = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  return new Date(Date.UTC(y, m - 1, d + days, 0, rem)).toISOString();
}

export function isoToMinutes(iso: string): number { return minutesSinceMidnight(iso); }

/** Minutes since IST midnight for a Date (workspace tz). */
export function dateToMinutes(d: Date): number {
  return minutesSinceMidnight(d.toISOString());
}

export function addDaysKey(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return format(addDays(new Date(y, m - 1, d), n), "yyyy-MM-dd");
}

export function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const start = addDays(first, -first.getDay());
  const cells: string[] = [];
  for (let i = 0; i < 42; i++) cells.push(format(addDays(start, i), "yyyy-MM-dd"));
  return cells;
}

/** Local weekday 0=Sun..6=Sat for a date key. */
export function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** 12-hour wall clock label from minutes. */
export function fmtWall(minutes: number): string {
  const h24 = Math.floor(((minutes % 1440) + 1440) % 1440 / 60);
  const m = ((minutes % 60) + 60) % 60;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${ampm}` : `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}
export function fmtWallRange(aMin: number, bMin: number): string { return `${fmtWall(aMin)}–${fmtWall(bMin)}`; }

/** Clock label with minutes, e.g. "10:00 AM". Matches the database clash messages exactly. */
export function fmtClock(minutes: number): string {
  const h24 = Math.floor(((minutes % 1440) + 1440) % 1440 / 60);
  const m = ((minutes % 60) + 60) % 60;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}
export function fmtClockRange(aMin: number, bMin: number): string { return `${fmtClock(aMin)}–${fmtClock(bMin)}`; }

export function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
export function roundToStep(minutes: number): number { return Math.round(minutes / STEP_MINUTES) * STEP_MINUTES; }
export function minutesToHoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Epoch ms of local midnight (Asia/Kolkata) at the start of a workspace date. Pure arithmetic, no Date local tz. */
export function istMidnightMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - IST_OFFSET_MIN * 60_000;
}

/** Workspace date key shifted by n days (pure UTC arithmetic). */
export function shiftDateKey(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Epoch ms for workspace wall minutes on a date. Minutes may exceed 1440 (next day) or be negative. */
export function wallMinutesMs(dateKey: string, minutes: number): number {
  return istMidnightMs(dateKey) + minutes * 60_000;
}

/** End time HH:mm for a start and a duration in minutes. Clamped to 23:45 so a booking never crosses midnight in the form. */
export function endAfter(startHHMM: string, durationMin: number): string {
  const end = hhmmToMin(startHHMM) + durationMin;
  return toHHMM(Math.min(Math.max(end, 0), 23 * 60 + 45));
}
