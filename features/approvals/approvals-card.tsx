"use client";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import type { Task } from "@/lib/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { decideUnavailability } from "@/lib/data/mutations";
import { loadLeaveClashes, type LeaveClash } from "@/lib/data/notifications";
import { TaskPanel } from "@/features/tasks/task-panel";
import { fmtWallRange, minutesSinceMidnight, todayKey } from "@/lib/time";

/** Admin list of leave and busy requests waiting for a decision. Leave that overlaps scheduled work is flagged. */
export function ApprovalsCard() {
  const { people, unavailability, tasks, supabase, revision } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [clashes, setClashes] = useState<Record<string, LeaveClash[] | "failed">>({});
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const waiting = unavailability
    .filter((u) => u.approval === "pending")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const waitingKey = waiting.map((u) => u.id).join(",");

  // Re-check overlaps whenever the waiting list changes or realtime reports a change, so a
  // reschedule clears the warning without a reload.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const leaves = waiting.filter((u) => u.kind === "leave");
    Promise.all(
      leaves.map(async (u) => {
        try {
          return [u.id, await loadLeaveClashes(supabase, u.id)] as const;
        } catch {
          return [u.id, "failed"] as const;
        }
      })
    ).then((pairs) => {
      if (active) setClashes(Object.fromEntries(pairs));
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the ids and revision, not object identity
  }, [supabase, waitingKey, revision]);

  if (waiting.length === 0) return null;

  async function decide(id: string, approval: "approved" | "rejected") {
    setError(null);
    setPendingId(id);
    try {
      await decideUnavailability(supabase, id, approval);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the decision.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section className="card p-6" aria-labelledby="approvals-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="approvals-title">{S.flows.approvals}</h2>
        <span className="hint">{S.flows.needsDecision(waiting.length)}</span>
      </div>
      {error && <p role="alert" className="mt-2 text-body text-overdue-fg">{error}</p>}
      <ul className="mt-4 space-y-4">
        {waiting.map((u) => {
          const person = people.find((p) => p.id === u.personId);
          const start = new Date(u.startsAt);
          const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(start);
          const startMin = minutesSinceMidnight(u.startsAt);
          const endMin = minutesSinceMidnight(u.endsAt);
          const found = clashes[u.id];
          const clashList = Array.isArray(found) ? found : [];
          const blocked = clashList.length > 0;
          return (
            <li key={u.id} className="rounded-card border border-border px-4 py-4">
              <div className="flex flex-wrap items-center gap-4">
                {person && <Avatar name={person.name} color={person.color} size={32} />}
                <div className="min-w-0 flex-1">
                  <div className="text-body font-medium">
                    {person?.name ?? ""} · {u.kind === "leave" ? S.flows.kindLeave : S.flows.kindBusy}
                  </div>
                  <div className="hint">
                    {dateKey === todayKey() ? "" : `${dateKey} · `}{fmtWallRange(startMin, endMin)}{u.note ? ` · ${u.note}` : ""}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={pendingId === u.id || blocked} onClick={() => decide(u.id, "approved")}><Check size={16} aria-hidden="true" /> {S.flows.approve}</Button>
                  <Button size="sm" variant="secondary" disabled={pendingId === u.id} onClick={() => decide(u.id, "rejected")}><X size={16} aria-hidden="true" /> {S.flows.reject}</Button>
                </div>
              </div>
              {u.kind === "leave" && found === undefined && <p className="hint mt-2">{S.clash.checking}</p>}
              {u.kind === "leave" && found === "failed" && <p className="hint mt-2">{S.clash.failed}</p>}
              {blocked && (
                <div role="status" className="mt-4 rounded-card bg-warn-bg px-4 py-4 text-body text-ink">
                  <p>{S.clash.warning(clashList.length)}</p>
                  <ul className="mt-2 space-y-1">
                    {clashList.map((c) => {
                      const task = tasks.find((t) => t.id === c.taskId);
                      return (
                        <li key={c.blockId} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 truncate">{c.taskTitle}</span>
                          {task && (
                            <Button size="sm" variant="secondary" onClick={() => setOpenTask(task)}>{S.clash.reschedule}</Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </section>
  );
}
