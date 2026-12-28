import type { Person } from "@/lib/types";
import { hhmmToMin } from "@/lib/time";

export interface AxisRange { start: number; end: number; }

/** Time axis covering everyone's working hours, snapped to whole hours. */
export function axisRangeForDays(people: Pick<Person, "workStart" | "workEnd">[]): AxisRange {
  const valid = people
    .map((p) => ({ start: hhmmToMin(p.workStart), end: hhmmToMin(p.workEnd) }))
    .filter((r) => r.end > r.start);
  if (valid.length === 0) return { start: 9 * 60, end: 18 * 60 };
  const start = Math.floor(Math.min(...valid.map((r) => r.start)) / 60) * 60;
  const end = Math.ceil(Math.max(...valid.map((r) => r.end)) / 60) * 60;
  return { start, end: Math.max(end, start + 60) };
}

/** Clip a minute range to the axis; null when entirely outside. */
export function clippedRange(startMin: number, endMin: number, axis: AxisRange): [number, number] | null {
  const start = Math.max(startMin, axis.start);
  const end = Math.min(endMin, axis.end);
  return end > start ? [start, end] : null;
}

export function positionPct(minutes: number, axis: AxisRange): number {
  const pct = ((minutes - axis.start) / (axis.end - axis.start)) * 100;
  return Math.min(100, Math.max(0, pct));
}

export function widthPct(range: [number, number], axis: AxisRange): number {
  return Math.max(0, positionPct(range[1], axis) - positionPct(range[0], axis));
}
