"use client";
import { useState } from "react";
import type { Task } from "@/lib/types";
import type { PersonDay, TimelineItem } from "@/features/schedule/day";
import { Avatar } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { fmtWallRange, hhmmToMin } from "@/lib/time";
import { useWorkspace } from "@/lib/data/workspace-context";
import { HoldDialog, type HoldTarget } from "@/features/holds/hold-dialog";
import { cn } from "@/lib/cn";

/** Phone version of the day timeline: one list per person, in plain times. No sideways scrolling. */
export function DayList({ days, onTaskClick }: { days: PersonDay[]; onTaskClick: (task: Task) => void }) {
  return (
    <ul className="divide-y divide-border rounded-card border border-border" aria-label={S.calendar.dayTimeline}>
      {days.map((day) => {
        const { person } = day;
        const status = day.isHoliday ? S.today.holiday : day.leaveToday ? S.today.onLeave : !day.isWorkingDay ? S.today.offToday : null;
        const items = [...day.free, ...day.items, ...day.holds].sort((a, b) => a.startMin - b.startMin);
        return (
          <li key={person.id} className="p-3">
            <div className="flex items-center gap-3">
              <Avatar name={person.name} color={person.color} size={32} />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{person.name}</div>
                <div className="text-[13px] text-secondary tabular-nums">
                  {status ?? fmtWallRange(hhmmToMin(person.workStart), hhmmToMin(person.workEnd))}
                </div>
              </div>
            </div>
            {items.length > 0 && (
              <ul className="mt-2 pl-11">
                {items.map((item, i) => (
                  <DayListItem key={`${item.kind}-${i}`} item={item} personName={person.name} onTaskClick={onTaskClick} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function DayListItem({ item, personName, onTaskClick }: { item: TimelineItem; personName: string; onTaskClick: (task: Task) => void }) {
  const range = fmtWallRange(item.startMin, item.endMin);
  if (item.kind === "hold") return <HoldListItem item={item} personName={personName} range={range} />;
  const label =
    item.kind === "free" ? S.today.free :
    item.kind === "leave" ? S.today.onLeave :
    item.kind === "busy" ? S.calendar.busy :
    item.label;
  const content = (
    <>
      <span className="w-36 shrink-0 text-[13px] text-secondary tabular-nums">{range}</span>
      <span className="min-w-0 truncate text-sm">{label}</span>
    </>
  );
  if (item.kind === "block" && item.task) {
    const task = item.task;
    return (
      <li>
        <button type="button" onClick={() => onTaskClick(task)} className="flex min-h-[44px] w-full items-center gap-3 rounded-card px-2 text-left hover:bg-bg">
          {content}
        </button>
      </li>
    );
  }
  return <li className="flex min-h-[44px] items-center gap-3 px-2">{content}</li>;
}

/** A hold on the phone list: dashed. Admins can open it to confirm or release. */
function HoldListItem({ item, personName, range }: { item: TimelineItem; personName: string; range: string }) {
  const { isAdmin } = useWorkspace();
  const [target, setTarget] = useState<HoldTarget | null>(null);
  const aria = S.holds.barAria(item.label, range);
  const content = (
    <>
      <span className="w-36 shrink-0 text-[13px] text-secondary tabular-nums">{range}</span>
      <span className="min-w-0 truncate text-sm text-primary">{item.label}</span>
    </>
  );
  const className = "flex min-h-[44px] w-full items-center gap-3 rounded-card border border-dashed border-primary px-2 text-left";
  return (
    <li>
      {isAdmin && item.holdId ? (
        <button
          type="button"
          aria-label={aria}
          onClick={() => setTarget({ holdId: item.holdId!, label: item.label, personName, startMin: item.startMin, endMin: item.endMin })}
          className={cn(className, "hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
        >
          {content}
        </button>
      ) : (
        <div aria-label={aria} className={cn(className, "px-2")}>{content}</div>
      )}
      <HoldDialog target={target} onClose={() => setTarget(null)} />
    </li>
  );
}
