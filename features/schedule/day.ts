import type { Holiday, Person, Task, Unavailability, WorkBlock } from "@/lib/types";
import {
  busyFor,
  clipSpan,
  dayBounds,
  freeSpans,
  holdsFor,
  isWorkingDay,
  minutesInDay,
  type Busy,
} from "@/lib/rules";
import { minutesSinceMidnight, todayKey } from "@/lib/time";

export interface TimelineItem {
  kind: "block" | "free" | "leave" | "busy" | "hold";
  /** Minutes from the IST midnight of the day, clipped to 0..1440. */
  startMin: number;
  endMin: number;
  task?: Task;
  /** For a hold: the hold's work block id, so the admin can confirm or release it. */
  holdId?: string;
  label: string;
}

export interface PersonDay {
  person: Person;
  dateKey: string;
  isHoliday: boolean;
  isWorkingDay: boolean;
  items: TimelineItem[];
  blocks: TimelineItem[];
  /** Holds (pencil-ins). Dashed on Today and Calendar; not busy and not in Free time. */
  holds: TimelineItem[];
  free: TimelineItem[];
  leaveToday: boolean;
}

function toItem(b: Busy, dateKey: string, tasks: Task[]): TimelineItem | null {
  const clipped = clipSpan(b.span, dayBounds(dateKey));
  if (!clipped) return null;
  const task = b.taskId ? tasks.find((t) => t.id === b.taskId) : undefined;
  return {
    kind: b.kind,
    startMin: minutesInDay(clipped.start, dateKey),
    endMin: minutesInDay(clipped.end, dateKey),
    task,
    label: b.kind === "block" ? (task?.title ?? "Work") : b.label,
  };
}

/** One person's day in workspace time. Spans that cross midnight appear clipped on each day they touch. */
export function buildDay(
  person: Person,
  dateKey: string,
  blocks: WorkBlock[],
  unavailability: Unavailability[],
  tasks: Task[],
  holidays: Holiday[],
): PersonDay {
  const isHoliday = holidays.some((h) => h.date === dateKey);
  const busy = busyFor(person.id, dateKey, blocks, unavailability, tasks);
  const all = busy.map((b) => toItem(b, dateKey, tasks)).filter((x): x is TimelineItem => x !== null);
  const blockItems = all.filter((i) => i.kind === "block");
  const leaveItems = all.filter((i) => i.kind === "leave");
  const free: TimelineItem[] = freeSpans(person, dateKey, isHoliday, busy).map((s) => ({
    kind: "free" as const,
    startMin: minutesInDay(s.start, dateKey),
    endMin: minutesInDay(s.end, dateKey),
    label: "Free",
  }));
  const holds: TimelineItem[] = [];
  for (const h of holdsFor(person.id, dateKey, blocks)) {
    const clipped = clipSpan(h.span, dayBounds(dateKey));
    if (!clipped) continue;
    holds.push({
      kind: "hold",
      startMin: minutesInDay(clipped.start, dateKey),
      endMin: minutesInDay(clipped.end, dateKey),
      holdId: h.id,
      label: h.label,
    });
  }
  return {
    person,
    dateKey,
    isHoliday,
    isWorkingDay: isWorkingDay(person, dateKey, isHoliday),
    items: [...all].sort((a, b) => a.startMin - b.startMin),
    blocks: blockItems.sort((a, b) => a.startMin - b.startMin),
    holds: holds.sort((a, b) => a.startMin - b.startMin),
    free,
    leaveToday: leaveItems.length > 0,
  };
}

/** The work block running right now (only meaningful for today's day). */
export function currentBlock(day: PersonDay, now = new Date()): TimelineItem | null {
  if (day.dateKey !== todayKey(now)) return null;
  const nowMin = minutesSinceMidnight(now.toISOString());
  return day.blocks.find((b) => b.startMin <= nowMin && b.endMin > nowMin) ?? null;
}
