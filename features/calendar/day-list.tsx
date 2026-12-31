"use client";
import type { Task } from "@/lib/types";
import type { PersonDay, TimelineItem } from "@/features/schedule/day";
import { Avatar } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { fmtWallRange, hhmmToMin } from "@/lib/time";

/** Phone version of the day timeline: one list per person, in plain times. No sideways scrolling. */
export function DayList({ days, onTaskClick }: { days: PersonDay[]; onTaskClick: (task: Task) => void }) {
  return (
    <ul className="divide-y divide-border rounded-card border border-border" aria-label={S.calendar.dayTimeline}>
      {days.map((day) => {
        const { person } = day;
        const status = day.isHoliday ? S.today.holiday : day.leaveToday ? S.today.onLeave : !day.isWorkingDay ? S.today.offToday : null;
        const items = [...day.free, ...day.items].sort((a, b) => a.startMin - b.startMin);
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
                  <DayListItem key={`${item.kind}-${i}`} item={item} onTaskClick={onTaskClick} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function DayListItem({ item, onTaskClick }: { item: TimelineItem; onTaskClick: (task: Task) => void }) {
  const range = fmtWallRange(item.startMin, item.endMin);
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
