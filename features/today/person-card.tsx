"use client";
import { useState } from "react";
import type { Task } from "@/lib/types";
import { currentBlock, type PersonDay } from "@/features/schedule/day";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { AssignButton } from "@/features/assign/assign-button";
import { useAssign } from "@/features/assign/assign-store";
import { TaskPanel } from "@/features/tasks/task-panel";
import { useWorkspace } from "@/lib/data/workspace-context";
import { S } from "@/lib/strings";
import { fmtWall, fmtWallRange, hhmmToMin, toHHMM } from "@/lib/time";
import { clippedRange, outsideHours, positionPct, widthPct, type AxisRange } from "@/features/calendar/gantt-layout";
import { isOverdue } from "@/lib/rules";
import { cn } from "@/lib/cn";

/** One person's today on the shared time axis. Time outside their working hours is shaded. */
export function PersonCard({ day, dateKey, nowMin, axis }: { day: PersonDay; dateKey: string; nowMin: number; axis: AxisRange }) {
  const { clients } = useWorkspace();
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const { open } = useAssign();
  const { person } = day;
  const nowDate = new Date();
  const current = currentBlock(day, nowDate);
  const freeNowSlot = day.free.find((f) => f.startMin <= nowMin && f.endMin > nowMin);
  const nextFree = day.free.find((f) => f.endMin > nowMin);
  const unavailable = day.items.filter((i) => i.kind === "busy" || i.kind === "leave");
  const ticks: number[] = [];
  for (let t = axis.start; t <= axis.end; t += 60) ticks.push(t);

  const badge = day.isHoliday
    ? { status: "neutral", label: S.today.holiday }
    : day.leaveToday
      ? { status: "neutral", label: S.today.onLeave }
      : !day.isWorkingDay
        ? { status: "neutral", label: S.today.offToday }
        : freeNowSlot
          ? { status: "free", label: S.today.freeNow }
          : current
            ? { status: "in_progress", label: S.today.workingNow }
            : null;

  const summary = day.isHoliday
    ? S.today.holiday
    : day.leaveToday
      ? S.today.onLeave
      : !day.isWorkingDay
        ? S.today.offToday
        : current
          ? `${current.task?.title ?? "Working"} · ${S.today.until(fmtWall(current.endMin))}`
          : nextFree
            ? `${S.today.free} ${fmtWallRange(nextFree.startMin, nextFree.endMin)}`
            : S.today.dayDone;

  return (
    <section className="card p-4" aria-label={person.name}>
      <div className="flex items-center gap-3">
        <Avatar name={person.name} color={person.color} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{person.name}</span>
            {badge && <Badge status={badge.status} label={badge.label} />}
          </div>
          <div className="hint truncate">{summary}</div>
        </div>
        {nextFree && (
          <AssignButton
            prefill={{ personIds: [person.id], date: dateKey, start: toHHMM(nextFree.startMin), end: toHHMM(nextFree.endMin) }}
            size="sm"
            variant="secondary"
          >
            {S.today.assign}
          </AssignButton>
        )}
      </div>

      {/* Mini day timeline */}
      <div className="relative mt-3 h-12 overflow-hidden rounded-md border border-border bg-bg" role="group" aria-label={`${person.name}: ${summary}`}>
        {ticks.map((t) => (
          <span key={t} aria-hidden="true" className="absolute inset-y-0 w-px bg-border" style={{ left: `${positionPct(t, axis)}%` }} />
        ))}

        {/* Outside working hours (or a day off) */}
        {outsideHours(day.isWorkingDay && !day.isHoliday ? [hhmmToMin(person.workStart), hhmmToMin(person.workEnd)] : null, axis).map(([a, b], i) => (
          <span
            key={`off-${i}`}
            aria-hidden="true"
            className="absolute inset-y-0 bg-border/40"
            style={{ left: `${positionPct(a, axis)}%`, width: `${widthPct([a, b], axis)}%` }}
          />
        ))}
        <span className="sr-only">{S.today.outsideHours}</span>

        {/* Free slots (future: clickable to assign; past: faded) */}
        {day.free.map((f, i) => {
          const range = clippedRange(f.startMin, f.endMin, axis);
          if (!range) return null;
          const style = { left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%` };
          if (f.endMin <= nowMin) return <span key={`free-${i}`} aria-hidden="true" className="absolute inset-y-1.5 rounded bg-free-bg/50" style={style} />;
          const rangeLabel = fmtWallRange(f.startMin, f.endMin);
          return (
            <button
              key={`free-${i}`}
              type="button"
              onClick={() => open({ personIds: [person.id], date: dateKey, start: toHHMM(f.startMin), end: toHHMM(f.endMin) })}
              aria-label={S.today.freeSegment(rangeLabel)}
              title={S.today.freeSegment(rangeLabel)}
              className="absolute inset-y-1.5 overflow-hidden rounded bg-free-bg px-1.5 text-left hover:brightness-95"
              style={style}
            >
              {widthPct(range, axis) >= 18 && <span className="block truncate text-[13px] font-medium text-free-fg">{S.today.free}</span>}
            </button>
          );
        })}

        {/* Busy / leave */}
        {unavailable.map((u, i) => {
          const range = clippedRange(u.startMin, u.endMin, axis);
          if (!range) return null;
          const label = u.kind === "leave" ? S.today.onLeave : S.calendar.busy;
          return (
            <span
              key={`unavail-${i}`}
              className="absolute inset-y-1.5 flex items-center overflow-hidden rounded border border-warn-fg/30 bg-warn-bg px-1.5 text-warn-fg"
              style={{ left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%`, backgroundImage: "repeating-linear-gradient(45deg, rgba(138,90,0,0.16) 0 6px, transparent 6px 12px)" }}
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
            "absolute inset-y-1.5 flex items-center gap-1.5 overflow-hidden rounded border border-primary/25 bg-[#EAF0FF] px-1.5 text-ink",
            overdue && "ring-1 ring-inset ring-overdue-fg/60"
          );
          const style = {
            left: `${positionPct(range[0], axis)}%`,
            width: `${widthPct(range, axis)}%`,
            ...(clientObj ? { borderLeft: `4px solid ${clientObj.color}` } : {}),
          };
          const inner = (
            <>
              {clientObj && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: clientObj.color }} />}
              {widthPct(range, axis) >= 24 && <span className="min-w-0 flex-1 truncate text-left text-[13px] font-medium">{b.label}</span>}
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

        {(day.isHoliday || !day.isWorkingDay) && !day.leaveToday && (
          <span className="absolute inset-0 flex items-center justify-center text-[13px] font-medium text-secondary">
            {day.isHoliday ? S.today.holiday : S.today.offToday}
          </span>
        )}

        {day.isWorkingDay && !day.leaveToday && nowMin >= axis.start && nowMin <= axis.end && (
          <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-primary/80" style={{ left: `${positionPct(nowMin, axis)}%` }} />
        )}
      </div>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </section>
  );
}
