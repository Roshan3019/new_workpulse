import type { Person, Task, TaskStatus, Unavailability, WorkBlock } from "./types";
import { fmtClockRange, istMidnightMs, localDateKey, shiftDateKey, STEP_MINUTES, weekdayOf, wallMinutesMs } from "./time";
import { isBefore } from "date-fns";

/**
 * Scheduling core. Everything works on absolute time spans (epoch ms, half-open [start, end)),
 * and a workspace day is IST midnight to the next IST midnight (Asia/Kolkata has no DST).
 * Spans that cross midnight are valid; each day only sees the part that falls inside it.
 */

export interface Span { start: number; end: number; }

export const MINUTE_MS = 60_000;
export const DAY_MS = 1440 * MINUTE_MS;
export const SLOT_MS = STEP_MINUTES * MINUTE_MS;

export interface Busy {
  span: Span;
  kind: "block" | "leave" | "busy";
  label: string;
  taskId?: string;
}

export function spanOf(startsAt: string, endsAt: string): Span {
  return { start: Date.parse(startsAt), end: Date.parse(endsAt) };
}

/** Half-open overlap: touching spans (one ends where the next starts) do not overlap. */
export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

/** IST day as a span: [midnight, next midnight). */
export function dayBounds(dateKey: string): Span {
  const start = istMidnightMs(dateKey);
  return { start, end: start + DAY_MS };
}

/** Part of a span inside bounds, or null. */
export function clipSpan(span: Span, bounds: Span): Span | null {
  const start = Math.max(span.start, bounds.start);
  const end = Math.min(span.end, bounds.end);
  return end > start ? { start, end } : null;
}

/** Minutes from the IST midnight of dateKey. Can be negative or above 1440 for spans outside the day. */
export function minutesInDay(ms: number, dateKey: string): number {
  return (ms - istMidnightMs(dateKey)) / MINUTE_MS;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Subtract [c0,c1] from [b0,b1] on plain numbers; returns remaining pieces. */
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

/** Subtract a set of spans from a set of spans. */
export function subtractSpans(base: Span[], cuts: Span[]): Span[] {
  let current = base.map((b) => [b.start, b.end] as [number, number]);
  for (const c of cuts) {
    const next: [number, number][] = [];
    for (const b of current) next.push(...subtractInterval(b, [c.start, c.end]));
    current = next;
  }
  return current.filter(([a, b]) => b > a).map(([start, end]) => ({ start, end }));
}

export function isWorkingDay(person: Person, dateKey: string, isHoliday: boolean): boolean {
  return !isHoliday && person.workingDays.includes(weekdayOf(dateKey));
}

/** The person's working hours on a date as a span, or null on a holiday / non-working day. */
export function workingSpan(person: Person, dateKey: string, isHoliday: boolean): Span | null {
  if (!isWorkingDay(person, dateKey, isHoliday)) return null;
  const start = istMidnightMs(dateKey) + hhmmToMinutes(person.workStart) * MINUTE_MS;
  const end = istMidnightMs(dateKey) + hhmmToMinutes(person.workEnd) * MINUTE_MS;
  return end > start ? { start, end } : null;
}

/** Everything that takes a person's time on a date: approved leave/busy and work blocks that overlap the day. */
export function busyFor(
  personId: string,
  dateKey: string,
  blocks: WorkBlock[],
  unavailability: Unavailability[],
  tasks: Task[],
  exceptTaskId?: string,
): Busy[] {
  const day = dayBounds(dateKey);
  const out: Busy[] = [];
  for (const u of unavailability) {
    if (u.personId !== personId || u.approval !== "approved") continue;
    const span = spanOf(u.startsAt, u.endsAt);
    if (!overlaps(span, day)) continue;
    out.push({
      span,
      kind: u.kind,
      label: u.kind === "leave" ? "On leave" : u.note || "Busy",
    });
  }
  for (const b of blocks) {
    if (b.personId !== personId) continue;
    // Holds are tentative: they never block a booking or Free now (see holdsFor).
    if (b.isHold) continue;
    if (exceptTaskId && b.taskId === exceptTaskId) continue;
    const span = spanOf(b.startsAt, b.endsAt);
    if (!overlaps(span, day)) continue;
    const t = b.taskId ? tasks.find((x) => x.id === b.taskId) : undefined;
    out.push({ span, kind: "block", label: t ? t.title : "Work", taskId: b.taskId ?? undefined });
  }
  return out;
}

export interface HoldSpan {
  id: string;
  span: Span;
  label: string;
}

/** Holds (pencil-ins) for one person on one IST date. Shown on Today and Calendar; never busy. */
export function holdsFor(personId: string, dateKey: string, blocks: WorkBlock[]): HoldSpan[] {
  const day = dayBounds(dateKey);
  const out: HoldSpan[] = [];
  for (const b of blocks) {
    if (!b.isHold || b.personId !== personId) continue;
    const span = spanOf(b.startsAt, b.endsAt);
    if (!overlaps(span, day)) continue;
    out.push({ id: b.id, span, label: b.holdLabel ?? "Hold" });
  }
  return out;
}

/** Free spans for a day: working hours minus busy time, keeping pieces of at least one 15-minute step. */
export function freeSpans(person: Person, dateKey: string, isHoliday: boolean, busy: Busy[]): Span[] {
  const ws = workingSpan(person, dateKey, isHoliday);
  if (!ws) return [];
  return subtractSpans([ws], busy.map((b) => b.span)).filter((s) => s.end - s.start >= SLOT_MS);
}

/** Does the free set fully contain the booking? */
export function isFreeFor(person: Person, dateKey: string, isHoliday: boolean, busy: Busy[], booking: Span): boolean {
  return freeSpans(person, dateKey, isHoliday, busy).some((s) => s.start <= booking.start && s.end >= booking.end);
}

/** Booking window for a date from workspace wall minutes (end may be past midnight). */
export function bookingSpan(dateKey: string, startMin: number, endMin: number): Span {
  return { start: wallMinutesMs(dateKey, startMin), end: wallMinutesMs(dateKey, endMin) };
}

/** Booking rules that do not depend on anyone's calendar. Returns a plain message, or null when valid. */
export function validateBooking(booking: Span, dateKey: string): string | null {
  if (booking.end <= booking.start) return "The end time must be after the start time.";
  const base = istMidnightMs(dateKey);
  if (booking.end > base + DAY_MS) return "A booking must finish by midnight.";
  if ((booking.start - base) % SLOT_MS !== 0 || (booking.end - base) % SLOT_MS !== 0) {
    return "Times must be in 15-minute steps.";
  }
  return null;
}

function describeBusy(b: Busy, dateKey: string): string {
  const clipped = clipSpan(b.span, dayBounds(dateKey)) ?? b.span;
  const range = fmtClockRange(minutesInDay(clipped.start, dateKey), minutesInDay(clipped.end, dateKey));
  const phrase =
    b.kind === "leave" ? "on leave" :
    b.kind === "busy" ? "busy" :
    `working on ${b.label}`;
  return `${phrase} ${range}`;
}

export type ConflictKind = "holiday" | "off" | "hours" | "clash";

export interface Conflict { kind: ConflictKind; message: string; }

/** Why a person cannot take a booking (kind + plain message), or null when they can. */
export function conflictDetail(person: Person, dateKey: string, isHoliday: boolean, busy: Busy[], booking: Span): Conflict | null {
  if (isHoliday) return { kind: "holiday", message: `${person.name} has a holiday on this day.` };
  const ws = workingSpan(person, dateKey, isHoliday);
  if (!ws) return { kind: "off", message: `${person.name} does not work on this day.` };
  if (booking.start < ws.start || booking.end > ws.end) {
    const hours = fmtClockRange(minutesInDay(ws.start, dateKey), minutesInDay(ws.end, dateKey));
    return { kind: "hours", message: `${person.name} works ${hours}.` };
  }
  const hits = busy.filter((b) => overlaps(b.span, booking));
  if (hits.length === 0) return null;
  return { kind: "clash", message: `${person.name} is ${hits.map((h) => describeBusy(h, dateKey)).join(", ")}.` };
}

/** Plain-language reason a person cannot take a booking, or null when they can. */
export function conflictFor(person: Person, dateKey: string, isHoliday: boolean, busy: Busy[], booking: Span): string | null {
  return conflictDetail(person, dateKey, isHoliday, busy, booking)?.message ?? null;
}

/** The first plain-language reason a set of people cannot take the booking, or null when all can. */
export function scheduleProblem(
  people: Person[],
  personIds: string[],
  dateKey: string,
  isHoliday: boolean,
  busyByPerson: Map<string, Busy[]>,
  booking: Span,
): string | null {
  if (personIds.length === 0) return "Pick at least one person.";
  const timeProblem = validateBooking(booking, dateKey);
  if (timeProblem) return timeProblem;
  for (const id of personIds) {
    const person = people.find((p) => p.id === id);
    if (!person) return "One of the people is not in this studio.";
    const conflict = conflictFor(person, dateKey, isHoliday, busyByPerson.get(id) ?? [], booking);
    if (conflict) return conflict;
  }
  return null;
}

/** People sorted: free for the exact window first, then by name. */
export function rankPeople(
  people: Person[],
  dateKey: string,
  isHoliday: boolean,
  busyByPerson: Map<string, Busy[]>,
  booking: Span,
): { person: Person; free: boolean; conflict: string | null; kind: ConflictKind | null }[] {
  return people
    .map((p) => {
      const busy = busyByPerson.get(p.id) ?? [];
      const detail = conflictDetail(p, dateKey, isHoliday, busy, booking);
      return { person: p, free: detail === null, conflict: detail?.message ?? null, kind: detail?.kind ?? null };
    })
    .sort((a, b) => Number(b.free) - Number(a.free) || a.person.name.localeCompare(b.person.name));
}

/** Overdue is calculated, never stored. */
export function isOverdue(task: Task, now = new Date()): boolean {
  if (task.status === "done") return false;
  if (!task.dueAt) return false;
  return isBefore(new Date(task.dueAt), now);
}

/**
 * Review flow for members (mirrors guard_task_status in the database):
 * start a pending task, send an in-progress task for review when it needs review,
 * or finish an in-progress task that does not. Everything else is an admin move.
 */
export function memberCanMove(from: TaskStatus, to: TaskStatus, needsReview: boolean): boolean {
  if (from === to) return true;
  if (from === "pending" && to === "in_progress") return true;
  if (from === "in_progress" && to === "in_review") return needsReview;
  if (from === "in_progress" && to === "done") return !needsReview;
  return false;
}

/**
 * People who can be scheduled or counted. Deactivated members keep their history
 * (tasks, bookings, names) but get no new work and no free time.
 */
export function schedulablePeople<T extends { active: boolean }>(people: T[]): T[] {
  return people.filter((p) => p.active);
}

/** One continuous free slot a person could take. Times are epoch ms; dateKey is the IST day. */
export interface FoundSlot {
  personId: string;
  personName: string;
  dateKey: string;
  start: number;
  end: number;
  /** The label of a hold this slot overlaps. Holds never block a slot; the panel shows a note. */
  overHold?: string;
}

export interface FindSlotsInput {
  people: Person[];
  /** Only these people. Empty or missing means everyone who is schedulable. */
  personIds?: string[];
  /** IST dates that are holidays. */
  holidayKeys: Set<string>;
  /** Approved leave, busy time and bookings for one person on one IST date. */
  busyFor: (personId: string, dateKey: string) => Busy[];
  /** Holds for one person on one IST date. Optional: when given, slots over a hold are marked. */
  holdsFor?: (personId: string, dateKey: string) => HoldSpan[];
  /** Search window [fromMs, untilMs). Callers pass "now" and the end of the due date, or +14 days. */
  fromMs: number;
  untilMs: number;
  durationMs: number;
  limit?: number;
}

/**
 * Earliest continuous free slots of one length, across people and days. Pure.
 * Uses the same free-time rules as the rest of the app: working days and hours, holidays,
 * approved leave and busy time, and bookings. A slot never joins two free gaps.
 * Starts sit on the 15-minute grid. The IST offset is +05:30, a multiple of 15 minutes,
 * so the epoch grid matches IST wall time.
 */
export function findSlots(input: FindSlotsInput): FoundSlot[] {
  const { durationMs, fromMs, untilMs } = input;
  const limit = input.limit ?? 3;
  if (durationMs <= 0 || durationMs % SLOT_MS !== 0 || untilMs <= fromMs || limit <= 0) return [];

  const ids = input.personIds ?? [];
  const people = schedulablePeople(input.people).filter((p) => ids.length === 0 || ids.includes(p.id));
  if (people.length === 0) return [];

  const searchFrom = Math.ceil(fromMs / SLOT_MS) * SLOT_MS;
  const firstKey = localDateKey(new Date(fromMs).toISOString());
  const lastKey = localDateKey(new Date(untilMs - 1).toISOString());
  const found: FoundSlot[] = [];

  let key = firstKey;
  for (let guard = 0; key <= lastKey && guard < 400; guard++, key = shiftDateKey(key, 1)) {
    const window = clipSpan({ start: searchFrom, end: untilMs }, dayBounds(key));
    if (!window) continue;
    for (const person of people) {
      const free = freeSpans(person, key, input.holidayKeys.has(key), input.busyFor(person.id, key));
      for (const piece of free) {
        const part = clipSpan(piece, window);
        if (!part || part.end - part.start < durationMs) continue;
        const slot = { start: part.start, end: part.start + durationMs };
        const hold = input.holdsFor?.(person.id, key).find((h) => overlaps(h.span, slot));
        found.push({ personId: person.id, personName: person.name, dateKey: key, ...slot, overHold: hold?.label });
      }
    }
  }

  found.sort((a, b) => a.start - b.start || a.personName.localeCompare(b.personName) || a.personId.localeCompare(b.personId));
  return found.slice(0, limit);
}
