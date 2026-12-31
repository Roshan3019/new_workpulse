"use client";
import { useState } from "react";
import type { Task } from "@/lib/types";
import type { PersonDay } from "@/features/schedule/day";
import { Avatar } from "@/components/ui/avatar";
import { AssignButton } from "@/features/assign/assign-button";
import { useAssign } from "@/features/assign/assign-store";
import { TaskPanel } from "@/features/tasks/task-panel";
import { useWorkspace } from "@/lib/data/workspace-context";
import { S } from "@/lib/strings";
import { fmtWall, fmtWallRange, hhmmToMin, toHHMM } from "@/lib/time";
import { clippedRange, outsideHours, positionPct, widthPct, type AxisRange } from "@/features/calendar/gantt-layout";
import { isOverdue } from "@/lib/rules";
import { cn } from "@/lib/cn";
import type { PersonStatus } from "./status";

/** Shared column template: name | now | timeline | assign. The header uses the same template. */
export const TODAY_GRID = "md:grid-cols-[200px_200px_minmax(0,1fr)_96px]";

export interface PersonRowProps {
  day: PersonDay;
  status: PersonStatus;
  overdueCount: number;
  dateKey: string;
  nowMin: number;
  axis: AxisRange;
}

/**
 * One person on Today. Desktop: one 64px row on the shared time axis.
 * Phone: text only (no timeline), with the current status and next booking.
 */
export function PersonRow({ day, status, overdueCount, dateKey, nowMin, axis }: PersonRowProps) {
  const { clients } = useWorkspace();
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const { open } = useAssign();
  const { person } = day;
  const nowDate = new Date();
  const nextFree = day.free.find((f) => f.endMin > nowMin);
  const unavailable = day.items.filter((i) => i.kind === "busy" || i.kind === "leave");
  const working = day.isWorkingDay && !day.isHoliday;
  const ticks: number[] = [];
  for (let t = axis.start; t <= axis.end; t += 60) ticks.push(t);
  const assignProps = nextFree
    ? { prefill: { personIds: [person.id], date: dateKey, start: toHHMM(nextFree.startMin), end: toHHMM(nextFree.endMin) } }
    : { prefill: { personIds: [person.id], date: dateKey } };

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-border px-4 py-3 last:border-b-0 md:h-16 md:gap-x-4 md:py-0 hover:bg-bg/60",
        TODAY_GRID,
      )}
    >
      {/* Name and, on phones, the status text */}
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={person.name} color={person.color} size={32} />
        <div className="min-w-0">
          <div className="truncate font-medium">{person.name}</div>
          <div className="truncate text-[13px] text-secondary md:hidden">{status.summary}</div>
          {status.next && <div className="truncate text-[13px] text-secondary md:hidden">{status.next}</div>}
          {overdueCount > 0 && <div className="truncate text-[13px] text-overdue-fg">{S.today.overdueCount(overdueCount)}</div>}
        </div>
      </div>

      {/* Now (desktop) */}
      <div className="hidden min-w-0 md:block">
        <div className="truncate text-sm">{status.summary}</div>
      </div>

      {/* Shared timeline (desktop) */}
      <div className="relative hidden h-10 overflow-hidden rounded-md bg-bg md:block">
        <span className="sr-only">{S.today.timeline}</span>
        {ticks.map((t) => (
          <span key={t} aria-hidden="true" className="absolute inset-y-0 w-px bg-border" style={{ left: `${positionPct(t, axis)}%` }} />
        ))}

        {/* Outside working hours (or a day off) */}
        {outsideHours(working ? [hhmmToMin(person.workStart), hhmmToMin(person.workEnd)] : null, axis).map(([a, b], i) => (
          <span
            key={`off-${i}`}
            aria-hidden="true"
            className="absolute inset-y-0 bg-border/50"
            style={{ left: `${positionPct(a, axis)}%`, width: `${widthPct([a, b], axis)}%` }}
          />
        ))}
        <span className="sr-only">{S.today.outsideHours}</span>

        {/* Free slots: past ones faded, upcoming ones open the Assign panel */}
        {day.free.map((f, i) => {
          const range = clippedRange(f.startMin, f.endMin, axis);
          if (!range) return null;
          const style = { left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%` };
          if (f.endMin <= nowMin) {
            return <span key={`free-${i}`} aria-hidden="true" className="absolute inset-y-1 rounded bg-free-bg/50" style={style} />;
          }
          const rangeLabel = fmtWallRange(f.startMin, f.endMin);
          return (
            <button
              key={`free-${i}`}
              type="button"
              onClick={() => open({ personIds: [person.id], date: dateKey, start: toHHMM(f.startMin), end: toHHMM(f.endMin) })}
              aria-label={S.today.freeSegment(rangeLabel)}
              title={S.today.freeSegment(rangeLabel)}
              className="absolute inset-y-1 overflow-hidden rounded bg-free-bg px-1.5 text-left hover:brightness-95"
              style={style}
            >
              {widthPct(range, axis) >= 14 && <span className="block truncate text-[13px] font-medium text-free-fg">{S.today.free}</span>}
            </button>
          );
        })}

        {/* Busy and leave */}
        {unavailable.map((u, i) => {
          const range = clippedRange(u.startMin, u.endMin, axis);
          if (!range) return null;
          const label = u.kind === "leave" ? S.today.onLeave : S.calendar.busy;
          return (
            <span
              key={`unavail-${i}`}
              className="absolute inset-y-1 flex items-center overflow-hidden rounded border border-warn-fg/30 bg-warn-bg px-1.5 text-warn-fg"
              style={{ left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%` }}
            >
              <span className="sr-only tabular-nums">{`${label} ${fmtWallRange(u.startMin, u.endMin)}`}</span>
              {widthPct(range, axis) >= 25 && <span aria-hidden="true" className="truncate text-[13px] font-medium">{label}</span>}
            </span>
          );
        })}

        {/* Task bars */}
        {day.blocks.map((b, i) => {
          const range = clippedRange(b.startMin, b.endMin, axis);
          if (!range) return null;
          const clientObj = b.task ? clients.find((c) => c.id === b.task!.clientId) : undefined;
          const overdue = b.task ? isOverdue(b.task, nowDate) : false;
          const label = `${b.label}, ${fmtWallRange(b.startMin, b.endMin)}`;
          const className = cn(
            "absolute inset-y-1 flex items-center gap-1.5 overflow-hidden rounded border border-primary/25 bg-primary-soft px-1.5 text-ink",
            overdue && "ring-1 ring-inset ring-overdue-fg/60",
          );
          const style = {
            left: `${positionPct(range[0], axis)}%`,
            width: `${widthPct(range, axis)}%`,
            ...(clientObj ? { borderLeft: `4px solid ${clientObj.color}` } : {}),
          };
          const inner = (
            <>
              {clientObj && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: clientObj.color }} />}
              {widthPct(range, axis) >= 20 && <span className="min-w-0 flex-1 truncate text-left text-[13px] font-medium">{b.label}</span>}
            </>
          );
          return b.task ? (
            <button key={`block-${i}`} type="button" onClick={() => setOpenTask(b.task!)} aria-label={label} title={label} className={cn(className, "hover:border-primary/60")} style={style}>
              {inner}
            </button>
          ) : (
            <span key={`block-${i}`} aria-label={label} className={className} style={style}>{inner}</span>
          );
        })}

        {working && !day.leaveToday && nowMin >= axis.start && nowMin <= axis.end && (
          <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-primary/80" style={{ left: `${positionPct(nowMin, axis)}%` }} />
        )}
      </div>

      {/* Assign */}
      <div className="flex justify-end">
        <AssignButton {...assignProps} size="sm" variant="secondary" aria-label={`${S.today.assign}: ${person.name}`}>
          {S.today.assign}
        </AssignButton>
      </div>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </li>
  );
}

/** Column titles and one hour header for every row. Desktop only. */
export function TodayListHeader({ axis }: { axis: AxisRange }) {
  const ticks: number[] = [];
  for (let t = axis.start; t <= axis.end; t += 60) ticks.push(t);
  return (
    <div className={cn("hidden h-9 items-center gap-x-4 border-b border-border px-4 text-[13px] text-secondary md:grid", TODAY_GRID)}>
      <span>{S.today.person}</span>
      <span>{S.today.now}</span>
      <div className="relative h-full" aria-hidden="true">
        {ticks.map((t, i) => {
          if (i % 2 !== 0) return null;
          const last = t === axis.end;
          const transform = i === 0 ? "translateX(0)" : last ? "translateX(-100%)" : "translateX(-50%)";
          return (
            <span key={t} className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap tabular-nums" style={{ left: `${positionPct(t, axis)}%`, transform }}>
              {fmtWall(t)}
            </span>
          );
        })}
      </div>
      <span className="sr-only">{S.today.assign}</span>
    </div>
  );
}
