"use client";
import { useState, type CSSProperties } from "react";
import type { Task } from "@/lib/types";
import type { PersonDay, TimelineItem } from "@/features/schedule/day";
import { Avatar } from "@/components/ui/avatar";
import { HoldDialog, type HoldTarget } from "@/features/holds/hold-dialog";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { fmtWall, fmtWallRange, hhmmToMin, minutesSinceMidnight, todayKey } from "@/lib/time";
import { isOverdue } from "@/lib/rules";
import { axisRangeForDays, clippedRange, positionPct, widthPct } from "./gantt-layout";
import { cn } from "@/lib/cn";

const COLUMNS = "192px minmax(568px, 1fr)";

export function DayGantt({ days, dateKey, onTaskClick }: { days: PersonDay[]; dateKey: string; onTaskClick: (task: Task) => void }) {
  const axis = axisRangeForDays(
    days.map((d) => d.person),
    days.flatMap((d) => d.items.map((i) => ({ startMin: i.startMin, endMin: i.endMin })))
  );
  const ticks: number[] = [];
  for (let t = axis.start; t <= axis.end; t += 60) ticks.push(t);
  const nowDate = new Date();
  const nowMin = minutesSinceMidnight(nowDate.toISOString());
  const showNow = dateKey === todayKey(nowDate) && nowMin >= axis.start && nowMin <= axis.end;

  return (
    <div>
      {/* Legend */}
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-caption text-secondary" aria-hidden="true">
        <span className="flex items-center gap-2">
          <span className="h-3 w-8 rounded-card border border-l-4 border-primary/30 border-l-primary bg-primary-soft" />
          {S.calendar.legendTask}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-8 rounded-card border border-free-fg/30 bg-free-bg" />
          {S.calendar.legendFree}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-8 rounded-card border border-warn-fg/30 bg-warn-bg" style={{ backgroundImage: "repeating-linear-gradient(45deg, rgba(138,90,0,0.18) 0 5px, transparent 5px 10px)" }} />
          {S.calendar.legendUnavailable}
        </span>
      </div>

      <div className="overflow-x-auto rounded-card border border-border" tabIndex={0} aria-label={S.calendar.dayTimeline}>
        <div className="min-w-[780px]">
          {/* Time axis */}
          <div className="grid" style={{ gridTemplateColumns: COLUMNS }}>
            <div className="sticky left-0 z-20 flex h-12 items-end border-b border-border bg-surface px-4 pb-2 text-caption font-medium text-secondary">
              {S.calendar.dayTimeline}
            </div>
            <div className="relative h-12 border-b border-border bg-surface" aria-hidden="true">
              {ticks.map((tick) => {
                const left = positionPct(tick, axis);
                return (
                  <span
                    key={tick}
                    className={cn("absolute top-3 -translate-x-1/2 whitespace-nowrap text-caption text-secondary tabular-nums", left === 0 && "translate-x-0", left === 100 && "-translate-x-full")}
                    style={{ left: `${left}%` }}
                  >
                    {fmtWall(tick)}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Person rows */}
          {days.map((day) => (
            <DayRow key={day.person.id} day={day} axis={axis} ticks={ticks} showNow={showNow} nowMin={nowMin} dateKey={dateKey} nowDate={nowDate} onTaskClick={onTaskClick} />
          ))}
        </div>
      </div>
    </div>
  );
}

function DayRow({
  day,
  axis,
  ticks,
  showNow,
  nowMin,
  dateKey,
  nowDate,
  onTaskClick,
}: {
  day: PersonDay;
  axis: ReturnType<typeof axisRangeForDays>;
  ticks: number[];
  showNow: boolean;
  nowMin: number;
  dateKey: string;
  nowDate: Date;
  onTaskClick: (task: Task) => void;
}) {
  const { person } = day;
  const workRange = clippedRange(hhmmToMin(person.workStart), hhmmToMin(person.workEnd), axis);
  const summary = rowSummary(day);
  const unavailable = day.items.filter((i) => i.kind === "busy" || i.kind === "leave");

  return (
    <div role="group" aria-label={summary} className="grid border-t border-border first:border-t-0" style={{ gridTemplateColumns: COLUMNS }}>
      {/* Person */}
      <div className="sticky left-0 z-10 flex h-16 items-center gap-4 border-r border-border bg-surface px-4">
        <Avatar name={person.name} color={person.color} size={32} />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-body font-medium">{person.name}</div>
          <div className="truncate text-caption text-secondary tabular-nums">{fmtWallRange(hhmmToMin(person.workStart), hhmmToMin(person.workEnd))}</div>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative h-16 overflow-hidden bg-bg">
        {ticks.map((tick) => (
          <span key={tick} aria-hidden="true" className="absolute inset-y-0 w-px bg-border" style={{ left: `${positionPct(tick, axis)}%` }} />
        ))}

        {workRange && (
          <span aria-hidden="true" className="absolute inset-y-0 bg-surface" style={barStyle(workRange, axis)} />
        )}

        {/* Free segments */}
        {day.free.map((item, i) => {
          const range = clippedRange(item.startMin, item.endMin, axis);
          if (!range) return null;
          const duration = item.endMin - item.startMin;
          return (
            <span key={`free-${i}`} aria-hidden="true" className="absolute top-2 flex h-12 items-center overflow-hidden rounded-card border border-free-fg/25 bg-free-bg px-2" style={barStyle(range, axis)}>
              {duration >= 45 && (
                <span className="truncate whitespace-nowrap text-caption font-medium text-free-fg">
                  {duration >= 120 ? `${S.today.free} ${fmtWallRange(item.startMin, item.endMin)}` : S.today.free}
                </span>
              )}
            </span>
          );
        })}

        {/* Busy / leave segments */}
        {unavailable.map((item, i) => {
          const range = clippedRange(item.startMin, item.endMin, axis);
          if (!range) return null;
          const label = item.kind === "leave" ? S.today.onLeave : S.calendar.busy;
          return (
            <span
              key={`unavail-${i}`}
              className="absolute top-2 flex h-12 items-center overflow-hidden rounded-card border border-warn-fg/30 bg-warn-bg px-2 text-warn-fg"
              style={{ ...barStyle(range, axis), backgroundImage: "repeating-linear-gradient(45deg, rgba(138,90,0,0.16) 0 6px, transparent 6px 12px)" }}
            >
              <span className="sr-only">{`${label} ${fmtWallRange(item.startMin, item.endMin)}`}</span>
              {item.endMin - item.startMin >= 90 && <span aria-hidden="true" className="truncate whitespace-nowrap text-caption font-medium">{label}</span>}
            </span>
          );
        })}

        {/* Task bars */}
        {day.blocks.map((item, i) => (
          <TaskBar key={`task-${i}`} item={item} axis={axis} nowDate={nowDate} onTaskClick={onTaskClick} />
        ))}

        {/* Holds: dashed outline, transparent so a booking under it stays visible; admins can open them */}
        {day.holds.map((item, i) => (
          <HoldBar key={`hold-${i}`} item={item} axis={axis} personName={person.name} />
        ))}

        {/* Holiday / day off label */}
        {(day.isHoliday || !day.isWorkingDay) && (
          <span className="absolute inset-0 flex items-center justify-center text-caption font-medium text-secondary">
            {day.isHoliday ? S.calendar.holidayMark : S.today.offToday}
          </span>
        )}

        {/* Now line (today only) */}
        {showNow && dateKey === todayKey(nowDate) && (
          <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-primary/70" style={{ left: `${positionPct(nowMin, axis)}%` }} />
        )}
      </div>
    </div>
  );
}

function HoldBar({ item, axis, personName }: { item: TimelineItem; axis: ReturnType<typeof axisRangeForDays>; personName: string }) {
  const { isAdmin } = useWorkspace();
  // The dialog target is kept in state so it stays the same object while the admin types.
  const [target, setTarget] = useState<HoldTarget | null>(null);
  const range = clippedRange(item.startMin, item.endMin, axis);
  if (!range) return null;
  const timeLabel = fmtWallRange(item.startMin, item.endMin);
  const aria = S.holds.barAria(item.label, timeLabel);
  const className = "absolute top-1/2 flex h-10 -translate-y-1/2 items-center gap-1 overflow-hidden rounded-card border border-dashed border-primary bg-transparent px-2 text-primary";
  const content = (
    <>
      <span className="min-w-0 flex-1 truncate text-left text-caption font-medium">{item.label}</span>
      {item.endMin - item.startMin >= 180 && <span aria-hidden="true" className="shrink-0 text-caption tabular-nums text-secondary">{timeLabel}</span>}
    </>
  );
  function open() {
    if (!item.holdId) return;
    setTarget({ holdId: item.holdId, label: item.label, personName, startMin: item.startMin, endMin: item.endMin });
  }
  return (
    <>
      {isAdmin && item.holdId ? (
        <button
          type="button"
          onClick={open}
          aria-label={aria}
          title={aria}
          className={cn(className, "transition-colors duration-150 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
          style={barStyle(range, axis)}
        >
          {content}
        </button>
      ) : (
        <span aria-label={aria} className={className} style={barStyle(range, axis)}>{content}</span>
      )}
      <HoldDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function TaskBar({ item, axis, nowDate, onTaskClick }: { item: TimelineItem; axis: ReturnType<typeof axisRangeForDays>; nowDate: Date; onTaskClick: (task: Task) => void }) {
  const { clients } = useWorkspace();
  const range = clippedRange(item.startMin, item.endMin, axis);
  if (!range) return null;
  const client = item.task ? clients.find((c) => c.id === item.task!.clientId) : undefined;
  const overdue = item.task ? isOverdue(item.task, nowDate) : false;
  const timeLabel = fmtWallRange(item.startMin, item.endMin);
  const ariaLabel = [
    `${item.label} ${timeLabel}`,
    client?.name,
    item.task ? (overdue ? S.status.overdue : S.status[item.task.status]) : null,
  ].filter(Boolean).join(", ");
  const duration = item.endMin - item.startMin;

  const content = (
    <>
      {client && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: client.color }} />}
      <span className="min-w-0 flex-1 truncate text-left text-caption font-medium">{item.label}</span>
      {duration >= 180 && <>{" "}<span aria-hidden="true" className="shrink-0 text-caption text-secondary tabular-nums">{timeLabel}</span></>}
    </>
  );
  const className = cn(
    "absolute top-1/2 flex h-10 -translate-y-1/2 items-center gap-1 overflow-hidden rounded-card border border-primary/25 bg-primary-soft px-2 text-ink",
    overdue && "ring-1 ring-inset ring-overdue-fg/60"
  );
  const style: CSSProperties = {
    ...barStyle(range, axis),
    ...(client ? { borderLeft: `4px solid ${client.color}` } : {}),
  };

  if (!item.task) return <span className={className} style={style} aria-label={ariaLabel}>{content}</span>;
  return (
    <button type="button" className={cn(className, "hover:border-primary/60 focus-visible:z-10")} style={style} title={ariaLabel} aria-label={S.calendar.openTask(ariaLabel)} onClick={() => onTaskClick(item.task!)}>
      {content}
    </button>
  );
}

function barStyle(range: [number, number], axis: ReturnType<typeof axisRangeForDays>): CSSProperties {
  return { left: `${positionPct(range[0], axis)}%`, width: `${widthPct(range, axis)}%` };
}

function rowSummary(day: PersonDay): string {
  const { person } = day;
  if (day.isHoliday) return `${person.name}: ${S.today.holiday}`;
  if (day.leaveToday) return `${person.name}: ${S.today.onLeave}`;
  if (!day.isWorkingDay) return `${person.name}: ${S.today.offToday}`;
  const freeText = day.free.map((f) => `${S.today.free} ${fmtWallRange(f.startMin, f.endMin)}`).join(", ");
  const taskText = day.blocks.map((b) => `${b.label} ${fmtWallRange(b.startMin, b.endMin)}`).join(", ");
  return [person.name, taskText, freeText].filter(Boolean).join(". ");
}
