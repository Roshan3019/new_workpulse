import type { PersonDay } from "@/features/schedule/day";
import { S } from "@/lib/strings";
import { fmtWall } from "@/lib/time";

export type PersonState = "free" | "working" | "later" | "leave" | "holiday" | "off" | "done";

export interface PersonStatus {
  state: PersonState;
  /** Plain words and real times: "Working: Website edit until 4 PM", "Free until 6 PM". */
  summary: string;
  /** The next booking after now, e.g. "Next: Packaging at 2 PM", or null. */
  next: string | null;
}

/** What a person is doing at nowMin (minutes since IST midnight), in words. Pure. */
export function personStatus(day: PersonDay, nowMin: number): PersonStatus {
  const upcoming = day.blocks.filter((b) => b.startMin > nowMin).sort((a, b) => a.startMin - b.startMin)[0];
  const next = upcoming ? S.today.nextBooking(upcoming.label, fmtWall(upcoming.startMin)) : null;

  if (day.isHoliday) return { state: "holiday", summary: S.today.holiday, next: null };
  if (day.leaveToday) return { state: "leave", summary: S.today.onLeave, next: null };
  if (!day.isWorkingDay) return { state: "off", summary: S.today.offToday, next: null };

  const freeNow = day.free.find((f) => f.startMin <= nowMin && f.endMin > nowMin);
  if (freeNow) return { state: "free", summary: S.today.freeUntil(fmtWall(freeNow.endMin)), next };

  const current = day.blocks.find((b) => b.startMin <= nowMin && b.endMin > nowMin);
  if (current) {
    return { state: "working", summary: S.today.workingOn(current.label, fmtWall(current.endMin)), next };
  }

  const later = day.free.find((f) => f.startMin > nowMin);
  if (later) return { state: "later", summary: S.today.freeFrom(fmtWall(later.startMin)), next };

  return { state: "done", summary: S.today.dayDone, next: null };
}
