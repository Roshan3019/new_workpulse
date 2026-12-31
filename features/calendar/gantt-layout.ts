import type { Person } from "@/lib/types";
import { hhmmToMin } from "@/lib/time";

export interface AxisRange { start: number; end: number; }

/**
 * Time axis covering everyone's working hours AND every booking or busy span on the day,
 * snapped to whole hours. Without the items, a booking outside working hours would be clipped away.
 */
export function axisRangeForDays(
  people: Pick<Person, "workStart" | "workEnd">[],
  items: { startMin: number; endMin: number }[] = []
): AxisRange {
  const valid = people
    .map((p) => ({ start: hhmmToMin(p.workStart), end: hhmmToMin(p.workEnd) }))
    .filter((r) => r.end > r.start);
  const spans: { start: number; end: number }[] = [
    ...valid,
    ...items.filter((i) => i.endMin > i.startMin).map((i) => ({ start: i.startMin, end: i.endMin })),
  ];
  if (spans.length === 0) return { start: 9 * 60, end: 18 * 60 };
  const start = Math.max(0, Math.floor(Math.min(...spans.map((r) => r.start)) / 60) * 60);
  const end = Math.min(24 * 60, Math.ceil(Math.max(...spans.map((r) => r.end)) / 60) * 60);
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

/**
 * Ranges of the shared axis outside a person's working hours. Pass null for a day they do not work
 * (holiday, weekend off day): the whole axis is then outside.
 */
export function outsideHours(hours: [number, number] | null, axis: AxisRange): [number, number][] {
  if (!hours) return [[axis.start, axis.end]];
  const [ws, we] = hours;
  const out: [number, number][] = [];
  if (ws > axis.start) out.push([axis.start, Math.min(ws, axis.end)]);
  if (we < axis.end) out.push([Math.max(we, axis.start), axis.end]);
  return out.filter(([a, b]) => b > a);
}
