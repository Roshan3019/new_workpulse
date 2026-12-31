"use client";
import Link from "next/link";
import { ArrowRight, Clock3, ListChecks, TriangleAlert, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { AvatarStack } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { buildDay, currentBlock } from "@/features/schedule/day";
import { PersonCard } from "@/features/today/person-card";
import { freePeopleByHour, peakHour } from "@/features/today/insights";
import { axisRangeForDays, positionPct, type AxisRange } from "@/features/calendar/gantt-layout";
import { isOverdue, schedulablePeople } from "@/lib/rules";
import { fmtWall, fmtWallRange, minutesSinceMidnight, todayKey, nowISO } from "@/lib/time";
import { cn } from "@/lib/cn";
import { AssignButton } from "@/features/assign/assign-button";
import { ApprovalsCard } from "@/features/approvals/approvals-card";

export default function TodayPage() {
  const { people, tasks, workBlocks, unavailability, holidays } = useWorkspace();
  const now = new Date();
  const dateKey = todayKey(now);
  // Deactivated members are not counted, shown, or offered for Assign (their history stays on tasks).
  const active = schedulablePeople(people);
  const days = active.map((p) => buildDay(p, dateKey, workBlocks, unavailability, tasks, holidays));
  const nowMin = minutesSinceMidnight(nowISO());

  const freeNow = days.filter((d) => d.isWorkingDay && !d.leaveToday && d.free.some((f) => f.startMin <= nowMin && f.endMin > nowMin));
  const workingNow = days.filter((d) => d.isWorkingDay && currentBlock(d, now));
  const overdueTasks = tasks.filter((t) => isOverdue(t, now));
  const reviewTasks = tasks.filter((t) => t.status === "in_review");
  const unscheduledTasks = tasks.filter((t) => t.status === "pending" && !workBlocks.some((b) => b.taskId === t.id));
  const leavePending = unavailability.filter((u) => u.approval === "pending");
  const needsActionParts = [
    overdueTasks.length > 0 ? S.today.overdueCount(overdueTasks.length) : null,
    reviewTasks.length > 0 ? S.today.reviewWaiting(reviewTasks.length) : null,
    leavePending.length > 0 ? `${leavePending.length} ${S.today.leaveWaiting}` : null,
    unscheduledTasks.length > 0 ? `${unscheduledTasks.length} ${S.today.unscheduledTasks}` : null,
  ].filter(Boolean) as string[];

  // free people first, then by name
  const ordered = [...days].sort((a, b) => {
    const af = freeNow.some((f) => f.person.id === a.person.id) ? 0 : 1;
    const bf = freeNow.some((f) => f.person.id === b.person.id) ? 0 : 1;
    return af - bf || a.person.name.localeCompare(b.person.name);
  });

  // Chart data
  const axis = axisRangeForDays(active);
  const buckets = freePeopleByHour(days, axis);
  const peak = peakHour(buckets);
  const maxFree = Math.max(1, ...buckets.map((b) => b.count));
  const nowHourStart = Math.floor(nowMin / 60) * 60;
  const labelEvery = buckets.length > 12 ? 2 : 1;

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
    <AppShell role="admin" adminOnly>
      <PageHeader title={S.today.title}>
        <AssignButton />
      </PageHeader>

      <ApprovalsCard />

      {/* Counts */}
      <div className="mt-6 grid grid-cols-3 gap-3" role="list" aria-label="Today counts">
        <CountCard label={S.today.freeNow} value={freeNow.length} tone="free" icon={<Users size={16} aria-hidden="true" />}>
          {freeNow.length > 0 && <AvatarStack people={freeNow.map((d) => d.person)} max={4} size={22} />}
        </CountCard>
        <CountCard label={S.today.workingNow} value={workingNow.length} tone="neutral" icon={<Clock3 size={16} aria-hidden="true" />}>
          {workingNow.length > 0 && <AvatarStack people={workingNow.map((d) => d.person)} max={4} size={22} />}
        </CountCard>
        <CountCard label={S.today.overdue} value={overdueTasks.length} tone="overdue" icon={<ListChecks size={16} aria-hidden="true" />}>
          {overdueTasks.length > 0 && (
            <Link href="/tasks" className="inline-flex items-center gap-1 text-[13px] font-medium text-overdue-fg hover:underline">
              {S.today.viewTasks} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </CountCard>
      </div>

      {needsActionParts.length > 0 && (
        <div className="mt-4 flex items-start gap-3 card px-4 py-3" role="status">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn-fg" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-medium">{S.today.needsAction}: </span>
            <span className="text-secondary">{needsActionParts.join(" · ")}</span>
          </p>
          <Link href="/tasks" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
            {S.today.viewTasks} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Insight charts */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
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
                  <span className="h-5 text-[13px] leading-5 text-secondary tabular-nums">
                    {i % labelEvery === 0 ? fmtWall(b.startMin) : ""}
                  </span>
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

      {/* People today — visual timelines */}
      <p className="mt-8 text-xs text-secondary">{S.today.timelineHint}</p>
      <TimeHeader axis={axis} />
      <div className="mt-2 space-y-3">
        {ordered.map((day) => (
          <PersonCard key={day.person.id} day={day} dateKey={dateKey} nowMin={nowMin} axis={axis} />
        ))}
      </div>
    </AppShell>
  );
}

/** One hour header for every row, so the same position means the same time for everyone. */
function TimeHeader({ axis }: { axis: AxisRange }) {
  const ticks: number[] = [];
  for (let t = axis.start; t <= axis.end; t += 60) ticks.push(t);
  return (
    <div className="relative mt-4 h-5 px-4" aria-hidden="true">
      {ticks.map((t, i) => (
        <span
          key={t}
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[13px] text-secondary tabular-nums"
          style={{ left: `calc(16px + (100% - 32px) * ${positionPct(t, axis) / 100})` }}
        >
          {i % 2 === 0 ? fmtWall(t) : ""}
        </span>
      ))}
    </div>
  );
}

function CountCard({
  label,
  value,
  tone,
  icon,
  children,
}: {
  label: string;
  value: number;
  tone: "free" | "overdue" | "neutral";
  icon: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("card px-4 py-3", tone === "free" && "border-free-fg/20", tone === "overdue" && value > 0 && "border-overdue-fg/20")} role="listitem">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] text-secondary">{label}</div>
        <span className={cn("text-secondary", tone === "free" && "text-free-fg", tone === "overdue" && value > 0 && "text-overdue-fg")} aria-hidden="true">{icon}</span>
      </div>
      <div className={cn("text-2xl font-semibold tabular-nums", tone === "free" && "text-free-fg", tone === "overdue" && value > 0 && "text-overdue-fg")}>{value}</div>
      {children && <div className="mt-2 min-h-[22px]">{children}</div>}
    </div>
  );
}
