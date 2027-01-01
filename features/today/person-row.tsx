"use client";
import { Fragment, useState } from "react";
import { HoldDialog, type HoldTarget } from "@/features/holds/hold-dialog";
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

export interface PersonRowProps {
  day: PersonDay;
  status: PersonStatus;
  overdueCount: number;
  dateKey: string;
  nowMin: number;
  axis: AxisRange;
}

/**
 * One person on Today, as a card: name, status, and time in the header with Assign on the right,
 * then one timeline on the shared time axis. Task boxes show their own time range.
 */
export function PersonRow({ day, status, overdueCount, dateKey, nowMin, axis }: PersonRowProps) {
  const { clients, isAdmin } = useWorkspace();
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [openHold, setOpenHold] = useState<HoldTarget | null>(null);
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

  // Header line under the name: free hours, or the current task and when it ends.
  const current = day.blocks.find((b) => b.startMin <= nowMin && b.endMin > nowMin);
  const pill =
    status.state === "free" ? { label: S.today.freeNow, cls: "bg-free-bg text-free-fg" }
    : status.state === "working" ? { label: S.today.workingNow, cls: "bg-primary-soft text-primary-hover" }
    : null;

  return (
    <li className="card p-4 transition-colors duration-150 hover:border-primary/40">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={person.name} color={person.color} size={40} />
          <div className="min-w-0">
            {/* Name is the heading of the card: 16/600. Status is a caption chip, overdue a caption count. */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-body font-semibold">{person.name}</span>
              {pill && <span className={cn("rounded-full px-2 py-1 text-caption font-medium", pill.cls)}>{pill.label}</span>}
              {overdueCount > 0 && <span className="text-caption font-medium text-overdue-fg">{S.today.overdueCount(overdueCount)}</span>}
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap gap-x-2 text-caption text-secondary">
              {status.state === "free" && <span className="tabular-nums">{S.today.freeHours(fmtWallRange(hhmmToMin(person.workStart), hhmmToMin(person.workEnd)))}</span>}
              {status.state === "working" && current && (
                <>
                  <span className="truncate">{current.label}</span>
                  <span className="tabular-nums">{S.today.untilTime(fmtWall(current.endMin))}</span>
                </>
              )}
              {status.state !== "free" && status.state !== "working" && <span className="truncate">{status.summary}</span>}
            </div>
            {status.next && <div className="mt-1 truncate text-caption text-secondary">{status.next}</div>}
          </div>
        </div>
        <AssignButton {...assignProps} size="sm" variant="secondary" aria-label={`${S.today.assign}: ${person.name}`}>
          {S.today.assign}
        </AssignButton>
      </div>

      {/* Shared timeline */}
      <div className="relative mt-4 h-12 overflow-hidden rounded-card border border-border bg-bg">
        <span className="sr-only">{S.today.timeline}</span>
        {ticks.map((t) => (
          <span key={t} aria-hidden="true" className="absolute inset-y-0 w-px bg-border/70" style={{ left: `${positionPct(t, axis)}%` }} />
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
            return <span key={`free-${i}`} aria-hidden="true" className="absolute inset-y-1 rounded-card bg-free-bg/50" style={style} />;
          }
          const rangeLabel = fmtWallRange(f.startMin, f.endMin);
          return (
            <button
              key={`free-${i}`}
              type="button"
              onClick={() => open({ personIds: [person.id], date: dateKey, start: toHHMM(f.startMin), end: toHHMM(f.endMin) })}
              aria-label={S.today.freeSegment(rangeLabel)}
              title={S.today.freeSegment(rangeLabel)}
              className="absolute inset-y-1 overflow-hidden rounded-card bg-free-bg px-2 text-left transition-colors duration-150 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={style}
            >
              {widthPct(range, axis) >= 14 && <span className="block truncate text-caption font-medium text-free-fg">{S.today.free}</span>}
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
              className="absolute inset-y-1 flex items-center overflow-hidden rounded-card border border-warn-fg/30 bg-warn-bg px-2 text-warn-fg"
              style={{ left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%` }}
            >
              <span className="sr-only tabular-nums">{`${label} ${fmtWallRange(u.startMin, u.endMin)}`}</span>
              {widthPct(range, axis) >= 25 && <span aria-hidden="true" className="truncate text-caption font-medium">{label}</span>}
            </span>
          );
        })}

        {/* Task bars: name and time range, as on the calendar. Holds are dashed; admins can open them. */}
        {[...day.blocks.map((item) => ({ item, hold: false })), ...day.holds.map((item) => ({ item, hold: true }))].map(({ item: b, hold }, i) => {
          const range = clippedRange(b.startMin, b.endMin, axis);
          if (!range) return null;
          const clientObj = b.task ? clients.find((c) => c.id === b.task!.clientId) : undefined;
          const overdue = b.task ? isOverdue(b.task, nowDate) : false;
          const timeLabel = fmtWallRange(b.startMin, b.endMin);
          // Visible text is "label time" for a wide box, so the name keeps that order (WCAG 2.5.3).
          const label = hold ? S.holds.barAria(b.label, timeLabel) : `${b.label} ${timeLabel}`;
          const wide = widthPct(range, axis) >= 20;
          const className = cn(
            hold
              ? "absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded-card border border-dashed border-primary bg-transparent px-2 text-primary"
              : "absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded-card border border-primary/25 bg-primary-soft px-2 text-ink",
            overdue && "ring-1 ring-inset ring-overdue-fg/60",
          );
          const style = {
            left: `${positionPct(range[0], axis)}%`,
            width: `${widthPct(range, axis)}%`,
            ...(clientObj ? { borderLeft: `4px solid ${clientObj.color}` } : {}),
          };
          // Phones: the name is in the box and the time sits just outside it (a box cannot fit both).
          // Desktop: name and time share the box when it is wide enough; narrow boxes get the outside time.
          const inner = (
            <>
              {clientObj && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: clientObj.color }} />}
              <span className="min-w-0 flex-1 truncate text-left text-caption font-medium">{b.label}</span>{" "}
              <span className={cn("shrink-0 tabular-nums text-caption text-secondary", wide ? "hidden sm:inline" : "hidden")}>{timeLabel}</span>
            </>
          );
          const startPct = positionPct(range[0], axis);
          const endPct = startPct + widthPct(range, axis);
          const outside = (
            <span
              aria-hidden="true"
              className={cn("pointer-events-none absolute inset-y-1 flex items-center whitespace-nowrap text-caption tabular-nums text-secondary", wide && "sm:hidden")}
              style={endPct < 70 ? { left: `${endPct + 0.8}%` } : { right: `${100 - startPct + 0.8}%`, justifyContent: "flex-end" }}
            >
              {timeLabel}
            </span>
          );
          const openable = b.task ? true : hold && isAdmin;
          const box = openable ? (
            <button
              key={`block-${i}`}
              type="button"
              onClick={() => (b.task ? setOpenTask(b.task) : setOpenHold({ holdId: b.holdId!, label: b.label, personName: person.name, startMin: b.startMin, endMin: b.endMin }))}
              aria-label={label}
              title={label}
              className={cn(className, "transition-colors duration-150 hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
              style={style}
            >
              {inner}
            </button>
          ) : (
            <span key={`block-${i}`} aria-label={label} className={className} style={style}>{inner}</span>
          );
          return <Fragment key={`block-${i}`}>{box}{outside}</Fragment>;
        })}

        {working && !day.leaveToday && nowMin >= axis.start && nowMin <= axis.end && (
          <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-primary/80" style={{ left: `${positionPct(nowMin, axis)}%` }} />
        )}
      </div>
      <div className="mt-2 flex justify-between text-caption text-secondary tabular-nums" aria-hidden="true">
        <span>{fmtWall(axis.start)}</span>
        <span>{fmtWall(axis.end)}</span>
      </div>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
      <HoldDialog target={openHold} onClose={() => setOpenHold(null)} />
    </li>
  );
}
