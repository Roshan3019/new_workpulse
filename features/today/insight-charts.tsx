"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PersonDay } from "@/features/schedule/day";
import type { AxisRange } from "@/features/calendar/gantt-layout";
import type { Task } from "@/lib/types";
import { S } from "@/lib/strings";
import { fmtWall, fmtWallRange } from "@/lib/time";
import { cn } from "@/lib/cn";
import { isOverdue } from "@/lib/rules";
import { freePeopleByHour, peakHour } from "./insights";

/** Today's two charts: free people by hour, and tasks by status. Real counts, labelled in numbers. */
export function InsightCharts({ days, axis, nowMin, tasks, now }: { days: PersonDay[]; axis: AxisRange; nowMin: number; tasks: Task[]; now: Date }) {
  const buckets = freePeopleByHour(days, axis);
  const peak = peakHour(buckets);
  const maxFree = Math.max(1, ...buckets.map((b) => b.count));
  const nowHourStart = Math.floor(nowMin / 60) * 60;
  const labelEvery = buckets.length > 12 ? 2 : 1;

  const overdueTasks = tasks.filter((t) => isOverdue(t, now));
  const reviewTasks = tasks.filter((t) => t.status === "in_review");
  const statusRows = [
    { label: S.status.overdue, count: overdueTasks.length, bar: "bg-overdue-fg" },
    { label: S.status.in_review, count: reviewTasks.length, bar: "bg-warn-fg" },
    { label: S.status.in_progress, count: tasks.filter((t) => t.status === "in_progress").length, bar: "bg-primary" },
    { label: S.status.pending, count: tasks.filter((t) => t.status === "pending").length, bar: "bg-secondary" },
    { label: S.status.done, count: tasks.filter((t) => t.status === "done").length, bar: "bg-free-fg" },
  ];
  const maxStatus = Math.max(1, ...statusRows.map((r) => r.count));
  const statusInsight = [
    overdueTasks.length > 0 ? S.today.overdueCount(overdueTasks.length) : null,
    reviewTasks.length > 0 ? S.today.reviewWaiting(reviewTasks.length) : null,
  ].filter(Boolean).join(" · ") || S.today.nothingStuck;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-4" aria-label={S.today.freeByHour}>
        <h2 className="font-semibold">{S.today.freeByHour}</h2>
        <p className="hint mt-0.5">{S.today.freeByHourHint}</p>
        <div
          className="mt-4 flex items-end gap-1 sm:gap-1.5"
          role="img"
          aria-label={`${S.today.freeByHour}: ${buckets.map((b) => `${fmtWall(b.startMin)} — ${b.count}`).join(", ")}`}
        >
          {buckets.map((b, i) => {
            const isNow = b.startMin === nowHourStart;
            return (
              <div key={b.startMin} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className={cn("h-5 text-[13px] leading-5 tabular-nums", isNow ? "font-semibold text-primary" : "text-secondary")}>
                  {b.count > 0 ? b.count : ""}
                </span>
                <div
                  aria-hidden="true"
                  title={`${fmtWall(b.startMin)}: ${b.count}`}
                  className={cn("w-full rounded-t-md", isNow ? "bg-primary" : b.count > 0 ? "bg-free-fg/80" : "bg-border")}
                  style={{ height: b.count > 0 ? Math.max(8, Math.round((b.count / maxFree) * 88)) : 4 }}
                />
                <span className="h-5 text-[13px] leading-5 text-secondary tabular-nums">{i % labelEvery === 0 ? fmtWall(b.startMin) : ""}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm font-medium text-free-fg" role="status">
          {peak ? S.today.mostFree(fmtWallRange(peak.startMin, peak.startMin + 60), peak.count) : S.today.dayDone}
        </p>
      </section>

      <section className="card p-4" aria-label={S.today.tasksByStatus}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{S.today.tasksByStatus}</h2>
            <p className="hint mt-0.5">{S.today.viewTasks}</p>
          </div>
          <Link href="/tasks" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline" aria-label={S.today.viewTasks}>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-4 space-y-2.5" role="img" aria-label={`${S.today.tasksByStatus}: ${statusRows.map((r) => `${r.label} ${r.count}`).join(", ")}`}>
          {statusRows.map((r) => (
            <div key={r.label} className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-sm">{r.label}</span>
              <div className="h-5 flex-1 overflow-hidden rounded-md border border-border bg-bg" aria-hidden="true">
                <div className={cn("h-full rounded-md", r.bar)} style={{ width: r.count > 0 ? `${Math.max(6, (r.count / maxStatus) * 100)}%` : "0%" }} />
              </div>
              <span className="w-8 shrink-0 text-right text-sm font-medium tabular-nums">{r.count}</span>
            </div>
          ))}
        </div>
        <p className={cn("mt-4 text-sm font-medium", overdueTasks.length > 0 ? "text-overdue-fg" : reviewTasks.length > 0 ? "text-warn-fg" : "text-free-fg")} role="status">
          {statusInsight}
        </p>
      </section>
    </div>
  );
}
