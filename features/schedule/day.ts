import type { Holiday, Person, Task, Unavailability, WorkBlock } from "@/lib/types";
import { freeWallIntervals, sameDay, wallBlocksForDay } from "@/lib/rules";
import { fmtWall, fmtWallRange, localDateKey, minutesSinceMidnight, weekdayOf, wallToISO } from "@/lib/time";

export interface TimelineItem {
  kind: "block" | "free" | "leave" | "busy";
  startMin: number;
  endMin: number;
  task?: Task;
  label: string;
}
export interface PersonDay {
  person: Person;
  isHoliday: boolean;
  isWorkingDay: boolean;
  items: TimelineItem[];
  blocks: TimelineItem[];
  free: TimelineItem[];
  leaveToday: boolean;
}

export function buildDay(
  person: Person,
  dateKey: string,
  blocks: WorkBlock[],
  unavailability: Unavailability[],
  tasks: Task[],
  holidays: Holiday[]
): PersonDay {
  const isHoliday = holidays.some((h) => h.date === dateKey);
  const isWorkingDay = !isHoliday && weekdayOf(dateKey) !== 0 && person.workingDays.includes(weekdayOf(dateKey));
  const leave = unavailability.filter((u) => u.personId === person.id && u.approval === "approved" && u.kind === "leave" && sameDay(u.startsAt, dateKey));
  const busy = unavailability.filter((u) => u.personId === person.id && u.approval === "approved" && u.kind === "busy" && sameDay(u.startsAt, dateKey));
  const leaveToday = leave.length > 0;

  const wallBlocks = wallBlocksForDay(person.id, blocks, dateKey)
    .map((w) => ({ kind: "block" as const, startMin: w.startMin, endMin: w.endMin, task: tasks.find((t) => t.id === w.block.taskId), label: tasks.find((t) => t.id === w.block.taskId)?.title ?? "Work" }));
  const busyItems = busy.map((u) => ({ kind: "busy" as const, startMin: minutesSinceMidnight(u.startsAt), endMin: minutesSinceMidnight(u.endsAt), label: u.note || "Busy" }));

  const free: TimelineItem[] = isWorkingDay
    ? freeWallIntervals(person, weekdayOf(dateKey), isHoliday, [
        ...wallBlocks.map((b) => ({ startsAt: wallToISO(dateKey, toHHMM(b.startMin)), endsAt: wallToISO(dateKey, toHHMM(b.endMin)), kind: "block" as const, label: b.label })),
        ...busyItems.map((b) => ({ startsAt: wallToISO(dateKey, toHHMM(b.startMin)), endsAt: wallToISO(dateKey, toHHMM(b.endMin)), kind: "busy" as const, label: b.label })),
        ...leave.map((u) => ({ startsAt: u.startsAt, endsAt: u.endsAt, kind: "leave" as const, label: "On leave" })),
      ]).map(([a, b]) => ({ kind: "free" as const, startMin: a, endMin: b, label: "Free" }))
    : [];

  const leaveItems: TimelineItem[] = leave.map((u) => ({ kind: "leave" as const, startMin: minutesSinceMidnight(u.startsAt), endMin: minutesSinceMidnight(u.endsAt), label: "On leave" }));
  const items = [...wallBlocks, ...busyItems, ...leaveItems].sort((a, b) => a.startMin - b.startMin);
  return { person, isHoliday, isWorkingDay, items, blocks: wallBlocks, free, leaveToday };
}

function toHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function currentBlock(day: PersonDay, now = new Date()): TimelineItem | null {
  if (localDateKey(now.toISOString()) !== undefined) {
    const nowMin = minutesSinceMidnight(now.toISOString());
    return day.blocks.find((b) => b.startMin <= nowMin && b.endMin > nowMin) ?? null;
  }
  return null;
}

export function freeLabel(item: TimelineItem): string { return fmtWallRange(item.startMin, item.endMin); }
export { fmtWall };
