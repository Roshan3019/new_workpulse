import type { FreeInterval, Person, Task, Unavailability, WorkBlock } from "./types";
import { dateAnchor, fmtWall, fmtWallRange, localDateKey, minutesSinceMidnight, wallToISO, weekdayOf } from "./time";
import { isBefore } from "date-fns";

export interface BusyItem { startsAt: string; endsAt: string; kind: "block" | "leave" | "busy"; label: string; }

export function isWorkingDay(person: Person, weekday: number): boolean { return person.workingDays.includes(weekday); }

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Subtract [c0,c1] from [b0,b1]; returns remaining pieces. */
export function subtractInterval(base: [number, number], cut: [number, number]): [number, number][] {
  const [b0, b1] = base;
  const [c0, c1] = cut;
  if (c1 <= b0 || c0 >= b1) return [[b0, b1]];
  if (c0 <= b0 && c1 >= b1) return [];
  const out: [number, number][] = [];
  if (c0 > b0) out.push([b0, Math.min(c0, b1)]);
  if (c1 < b1) out.push([Math.max(c1, b0), b1]);
  return out;
}

/** Free intervals for a day in local wall minutes (0..1440). */
export function freeWallIntervals(person: Person, weekday: number, isHoliday: boolean, busy: BusyItem[]): [number, number][] {
  if (isHoliday || !isWorkingDay(person, weekday)) return [];
  let base: [number, number][] = [[hhmmToMinutes(person.workStart), hhmmToMinutes(person.workEnd)]];
  const sorted = [...busy].sort((a, b) => minutesSinceMidnight(a.startsAt) - minutesSinceMidnight(b.startsAt));
  for (const item of sorted) {
    const c0 = Math.max(0, minutesSinceMidnight(item.startsAt));
    const c1 = Math.min(1440, minutesSinceMidnight(item.endsAt));
    if (c1 <= c0) continue;
    const next: [number, number][] = [];
    for (const b of base) next.push(...subtractInterval(b, [c0, c1]));
    base = next;
  }
  return base.filter(([a, b]) => b - a >= 15);
}

/** Wall blocks for a person/day, clipped to that local day. */
export interface WallBlock { startMin: number; endMin: number; block: WorkBlock; }
export function wallBlocksForDay(personId: string, blocks: WorkBlock[], dateKey: string): WallBlock[] {
  return blocks
    .filter((b) => b.personId === personId && sameDay(b.startsAt, dateKey))
    .map((b) => ({ startMin: minutesSinceMidnight(b.startsAt), endMin: minutesSinceMidnight(b.endsAt), block: b }))
    .filter((w) => w.endMin > w.startMin)
    .sort((a, b) => a.startMin - b.startMin);
}

export function unavailabilityForDay(personId: string, items: Unavailability[], dateKey: string) {
  return items.filter((u) => u.personId === personId && u.approval === "approved" && (sameDay(u.startsAt, dateKey) || sameDay(u.endsAt, dateKey)));
}

/** Free intervals for a day as FreeInterval (ISO instants). */
export function freeIntervals(person: Person, dateKey: string, isHoliday: boolean, busy: BusyItem[]): FreeInterval[] {
  const weekday = weekdayOf(dateKey);
  return freeWallIntervals(person, weekday, isHoliday, busy).map(([a, b]) => ({
    startsAt: wallToISO(dateKey, toHHMM(a)),
    endsAt: wallToISO(dateKey, toHHMM(b)),
  }));
}

export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Does the free set fully contain [startMin,endMin]? */
export function isFreeFor(person: Person, dateKey: string, isHoliday: boolean, busy: BusyItem[], startMin: number, endMin: number): boolean {
  return freeWallIntervals(person, weekdayOf(dateKey), isHoliday, busy).some(([a, b]) => a <= startMin && b >= endMin);
}

/** Overdue is calculated, never stored. */
export function isOverdue(task: Task, now = new Date()): boolean {
  if (task.status === "done") return false;
  if (!task.dueAt) return false;
  return isBefore(new Date(task.dueAt), now);
}

/** Plain-language conflict description for a proposed window. */
export function conflictText(person: Person, dateKey: string, isHoliday: boolean, busy: BusyItem[], startMin: number, endMin: number): string | null {
  const weekday = weekdayOf(dateKey);
  if (isHoliday) return `${person.name} has a holiday on this day.`;
  if (!isWorkingDay(person, weekday)) return `${person.name} does not work on this day.`;
  const ws = hhmmToMinutes(person.workStart);
  const we = hhmmToMinutes(person.workEnd);
  if (startMin < ws || endMin > we) return `${person.name} works ${fmtWall(ws)}–${fmtWall(we)}.`;
  const conflicts = busy.filter((b) => {
    const c0 = minutesSinceMidnight(b.startsAt);
    const c1 = minutesSinceMidnight(b.endsAt);
    return c0 < endMin && c1 > startMin;
  });
  if (conflicts.length === 0) return null;
  return `${person.name} is ${conflicts.map((c) => `${c.label} ${fmtWallRange(minutesSinceMidnight(c.startsAt), minutesSinceMidnight(c.endsAt))}`).join(", ")}.`;
}

/** People sorted: free for the window first, then not free. */
export function rankPeopleByFree(
  people: Person[],
  dateKey: string,
  isHoliday: boolean,
  busyByPerson: Map<string, BusyItem[]>,
  startMin: number,
  endMin: number,
): { person: Person; free: boolean; conflict: string | null }[] {
  return people
    .map((p) => {
      const busy = busyByPerson.get(p.id) ?? [];
      const free = isFreeFor(p, dateKey, isHoliday, busy, startMin, endMin);
      return { person: p, free, conflict: free ? null : conflictText(p, dateKey, isHoliday, busy, startMin, endMin) };
    })
    .sort((a, b) => Number(b.free) - Number(a.free) || a.person.name.localeCompare(b.person.name));
}

/** Build busy items for a person on a date: approved leave + busy blocks + work blocks. */
export function busyItemsFor(personId: string, blocks: WorkBlock[], unavailability: Unavailability[], tasks: Task[], dateKey: string): BusyItem[] {
  const out: BusyItem[] = [];
  for (const u of unavailability) {
    if (u.personId !== personId || u.approval !== "approved") continue;
    if (!sameDay(u.startsAt, dateKey) && !sameDay(u.endsAt, dateKey)) continue;
    out.push({ startsAt: u.startsAt, endsAt: u.endsAt, kind: u.kind, label: u.kind === "leave" ? "On leave" : "Busy" });
  }
  for (const b of blocks) {
    if (b.personId !== personId) continue;
    if (!sameDay(b.startsAt, dateKey) && !sameDay(b.endsAt, dateKey)) continue;
    const t = tasks.find((x) => x.id === b.taskId);
    out.push({ startsAt: b.startsAt, endsAt: b.endsAt, kind: "block", label: t ? t.title : "Work" });
  }
  return out;
}

export function sameDay(iso: string, dateKey: string): boolean { return localDateKey(iso) === dateKey; }

export function dateAnchorFor(dateKey: string): Date { return dateAnchor(dateKey); }
