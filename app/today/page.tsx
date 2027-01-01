"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { buildDay } from "@/features/schedule/day";
import { personStatus } from "@/features/today/status";
import { PersonRow } from "@/features/today/person-row";
import { InsightCharts } from "@/features/today/insight-charts";
import { axisRangeForDays } from "@/features/calendar/gantt-layout";
import { isOverdue, schedulablePeople } from "@/lib/rules";
import { minutesSinceMidnight, todayKey, nowISO } from "@/lib/time";
import { cn } from "@/lib/cn";
import { AssignButton } from "@/features/assign/assign-button";
import { ApprovalsCard } from "@/features/approvals/approvals-card";

type Filter = "free" | "working" | "overdue";

export default function TodayPage() {
  const { people, tasks, workBlocks, unavailability, holidays } = useWorkspace();
  const [filter, setFilter] = useState<Filter | null>(null);
  const now = new Date();
  const dateKey = todayKey(now);
  const nowMin = minutesSinceMidnight(nowISO());

  // Deactivated members are not counted, shown, or offered for Assign (their history stays on tasks).
  const active = schedulablePeople(people);
  const axis = axisRangeForDays(active);
  const rows = active.map((p) => {
    const day = buildDay(p, dateKey, workBlocks, unavailability, tasks, holidays);
    const status = personStatus(day, nowMin);
    const overdueCount = tasks.filter((t) => t.assigneeIds.includes(p.id) && isOverdue(t, now)).length;
    return { day, status, overdueCount };
  });

  const counts: Record<Filter, number> = {
    free: rows.filter((r) => r.status.state === "free").length,
    working: rows.filter((r) => r.status.state === "working").length,
    overdue: rows.filter((r) => r.overdueCount > 0).length,
  };
  const visible = rows
    .filter((r) => {
      if (filter === "free") return r.status.state === "free";
      if (filter === "working") return r.status.state === "working";
      if (filter === "overdue") return r.overdueCount > 0;
      return true;
    })
    // free people first, then by name
    .sort((a, b) => Number(b.status.state === "free") - Number(a.status.state === "free") || a.day.person.name.localeCompare(b.day.person.name));

  const reviewCount = tasks.filter((t) => t.status === "in_review").length;
  const unscheduledCount = tasks.filter((t) => t.status === "pending" && !workBlocks.some((b) => b.taskId === t.id)).length;
  const needsAction = [
    reviewCount > 0 ? S.today.reviewWaiting(reviewCount) : null,
    unscheduledCount > 0 ? `${unscheduledCount} ${S.today.unscheduledTasks}` : null,
  ].filter(Boolean) as string[];

  const filters: { id: Filter; label: string }[] = [
    { id: "free", label: S.today.freeNow },
    { id: "working", label: S.today.workingNow },
    { id: "overdue", label: S.today.overdue },
  ];
  const emptyText: Record<Filter, string> = {
    free: S.today.emptyFree,
    working: S.today.emptyWorking,
    overdue: S.today.emptyOverdue,
  };

  return (
    <AppShell role="admin" adminOnly>
      <PageHeader title={S.today.title}>
        <AssignButton />
      </PageHeader>

      {/* Filters: one row, pressed when active. Press again to show everyone. 40px desktop / 48px phone. */}
      <div role="group" aria-label={S.today.filterLabel} className="mt-8 flex flex-wrap gap-2">
        {filters.map((f) => {
          const pressed = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={pressed}
              onClick={() => setFilter(pressed ? null : f.id)}
              className={cn(
                "inline-flex h-control items-center gap-2 rounded-card border px-4 text-body font-medium transition-colors duration-150 max-md:min-h-12",
                pressed ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface text-ink hover:bg-bg",
              )}
            >
              {f.label}
              <span className={cn("tabular-nums", pressed ? "text-primary" : "text-secondary")}>{counts[f.id]}</span>
            </button>
          );
        })}
      </div>

      {needsAction.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-4 card px-4 py-4" role="status">
          <TriangleAlert size={20} className="shrink-0 text-warn-fg" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-body">
            <span className="font-semibold">{S.today.needsAction}: </span>
            <span className="text-secondary">{needsAction.join(" · ")}</span>
          </p>
          <Link href="/tasks" className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-card px-2 text-body font-medium text-primary hover:bg-primary-soft max-md:min-h-12">
            {S.today.viewTasks} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}

      <div className="mt-6">
        <ApprovalsCard />
      </div>

      {/* People */}
      <div className="mt-6">
        {active.length === 0 ? (
          <EmptyList text={S.today.noPeople} />
        ) : visible.length === 0 ? (
          <EmptyList text={filter ? emptyText[filter] : S.today.noPeople} />
        ) : (
          <ul aria-label={S.today.title} className="space-y-4">
              {visible.map((r) => (
                <PersonRow
                  key={r.day.person.id}
                  day={r.day}
                  status={r.status}
                  overdueCount={r.overdueCount}
                  dateKey={dateKey}
                  nowMin={nowMin}
                  axis={axis}
                />
              ))}
          </ul>
        )}
        {active.length > 0 && visible.length > 0 && (
          <p className="mt-4 text-caption text-secondary">{S.today.timelineHint}</p>
        )}
      </div>

      {/* Charts sit below the people so the list stays above the fold. */}
      <div className="mt-8">
        <InsightCharts days={rows.map((r) => r.day)} axis={axis} nowMin={nowMin} tasks={tasks} now={now} />
      </div>
    </AppShell>
  );
}

function EmptyList({ text }: { text: string }) {
  return (
    <div className="card flex flex-col items-start gap-4 p-6">
      <p className="text-body text-secondary">{text}</p>
      <Link href="/people" className="inline-flex min-h-10 items-center gap-1 rounded-card px-1 text-body font-medium text-primary hover:bg-primary-soft max-md:min-h-12">
        {S.today.goToPeople} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}
