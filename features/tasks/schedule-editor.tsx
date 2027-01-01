"use client";
import { useMemo, useState } from "react";
import type { Task } from "@/lib/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { clearTaskSchedule, setTaskSchedule } from "@/lib/data/mutations";
import { bookingSpan, busyFor, rankPeople, scheduleProblem, schedulablePeople } from "@/lib/rules";
import { hhmmToMin, localDateKey, minutesSinceMidnight, toHHMM, todayKey, formatRange } from "@/lib/time";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const inputCls = "h-control w-full rounded-card border border-border bg-surface px-4 text-body focus:border-primary max-md:min-h-12";

/**
 * Book, move, or cancel a task's time. Admins can book anyone; members can only book
 * themselves on tasks they created or are on. Clashes are refused by the database too.
 */
export function ScheduleEditor({ task }: { task: Task }) {
  const ws = useWorkspace();
  const { people, tasks, workBlocks, unavailability, holidays, isAdmin, me, supabase, studioId, refresh } = ws;
  const canEdit = isAdmin || task.createdBy === me.userId || task.assigneeIds.includes(me.userId);
  const ctx = { supabase, studioId, userId: me.userId };

  const existing = workBlocks.filter((b) => b.taskId === task.id);
  const first = existing[0];
  const [dateKey, setDateKey] = useState(first ? localDateKey(first.startsAt) : todayKey());
  const [start, setStart] = useState(first ? toHHMM(minutesSinceMidnight(first.startsAt)) : "10:00");
  const [end, setEnd] = useState(first ? toHHMM(minutesSinceMidnight(first.endsAt)) : "12:00");
  const [personIds, setPersonIds] = useState<string[]>(
    task.assigneeIds.length > 0 ? task.assigneeIds : []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const candidates = useMemo(
    () => (isAdmin ? schedulablePeople(people) : people.filter((p) => p.id === me.userId)),
    [isAdmin, people, me.userId]
  );
  const isHoliday = holidays.some((h) => h.date === dateKey);
  const booking = bookingSpan(dateKey, hhmmToMin(start), hhmmToMin(end));
  // Ignore this task's own current booking, so moving it does not clash with itself.
  const busyByPerson = useMemo(
    () => new Map(people.map((p) => [p.id, busyFor(p.id, dateKey, workBlocks, unavailability, tasks, task.id)])),
    [people, dateKey, workBlocks, unavailability, tasks, task.id]
  );
  const ranked = useMemo(
    () => rankPeople(candidates, dateKey, isHoliday, busyByPerson, booking),
    [candidates, dateKey, isHoliday, busyByPerson, booking]
  );
  const problem = scheduleProblem(people, personIds, dateKey, isHoliday, busyByPerson, booking);

  function toggle(id: string) {
    setPersonIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await setTaskSchedule(ctx, task.id, { dateKey, start, end, personIds });
      await refresh();
      setNotice("Schedule saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the schedule.");
    } finally {
      setSaving(false);
    }
  }

  async function cancelBooking() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await clearTaskSchedule(ctx, task.id);
      await refresh();
      setPersonIds([]);
      setNotice("Booking cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel the booking.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="label mb-2">Booked now</div>
        {existing.length === 0 ? (
          <p className="hint">Not scheduled yet.</p>
        ) : (
          <ul className="space-y-2">
            {existing.map((b) => {
              const p = people.find((x) => x.id === b.personId);
              return (
                <li key={b.id} className="card flex items-center gap-4 px-4 py-2">
                  {p && <Avatar name={p.name} color={p.color} size={28} />}
                  <div>
                    <div className="text-body font-medium">{p?.name ?? "Unknown"}</div>
                    <div className="hint">{formatRange(b.startsAt, b.endsAt)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {canEdit && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <label className="col-span-2 block">
              <span className="label mb-2 block">Date</span>
              <input type="date" className={inputCls} value={dateKey} onChange={(e) => setDateKey(e.target.value)} />
            </label>
            <label className="block">
              <span className="label mb-2 block">Start</span>
              <input type="time" step={900} className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <span className="label mb-2 block">End</span>
              <input type="time" step={900} className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>

          <div>
            <div className="label mb-2">People</div>
            <ul className="space-y-2">
              {ranked.map(({ person, free, conflict }) => {
                const active = personIds.includes(person.id);
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggle(person.id)}
                      className={cn("card flex min-h-16 w-full items-center gap-4 px-4 py-2 text-left", active && "border-primary ring-1 ring-primary")}
                    >
                      <Avatar name={person.name} color={person.color} size={28} />
                      <span className="flex-1">
                        <span className="block text-body font-medium">{person.name}</span>
                        <span className={cn("block text-caption", free ? "text-free-fg" : "text-secondary")}>
                          {free ? "Free for this time" : conflict}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {problem && <p className="text-caption text-warn-fg bg-warn-bg rounded-card px-4 py-2">{problem}</p>}
          {error && <p role="alert" className="text-body text-overdue-fg">{error}</p>}
          {notice && <p role="status" className="text-body text-free-fg">{notice}</p>}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={saving || problem !== null}>
              {existing.length > 0 ? "Save move" : "Book time"}
            </Button>
            {existing.length > 0 && (
              <Button size="sm" variant="secondary" onClick={cancelBooking} disabled={saving}>
                Cancel booking
              </Button>
            )}
          </div>
        </>
      )}
      {!canEdit && <p className="hint">Only admins, the creator, or people on this task can change its time.</p>}
    </div>
  );
}
