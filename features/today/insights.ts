import type { PersonDay } from "@/features/schedule/day";
import type { AxisRange } from "@/features/calendar/gantt-layout";

export interface HourBucket { startMin: number; count: number; }

/** For each hour on the axis, how many people have any free time in that hour. */
export function freePeopleByHour(days: PersonDay[], axis: AxisRange): HourBucket[] {
  const buckets: HourBucket[] = [];
  for (let t = axis.start; t < axis.end; t += 60) {
    const count = days.filter(
      (d) => d.isWorkingDay && !d.leaveToday && d.free.some((f) => f.startMin < t + 60 && f.endMin > t)
    ).length;
    buckets.push({ startMin: t, count });
  }
  return buckets;
}

/** First hour with the highest free count (null when nobody is free all day). */
export function peakHour(buckets: HourBucket[]): HourBucket | null {
  let best: HourBucket | null = null;
  for (const b of buckets) if (!best || b.count > best.count) best = b;
  return best && best.count > 0 ? best : null;
}
