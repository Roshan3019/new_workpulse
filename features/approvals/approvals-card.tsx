"use client";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { decideUnavailability } from "@/lib/data/mutations";
import { fmtWallRange, minutesSinceMidnight, todayKey } from "@/lib/time";

/** Admin list of leave and busy requests waiting for a decision. */
export function ApprovalsCard() {
  const { people, unavailability, supabase } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const waiting = unavailability
    .filter((u) => u.approval === "pending")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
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
    <section className="mt-4 card p-5" aria-labelledby="approvals-title">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="approvals-title" className="font-semibold">{S.flows.approvals}</h2>
        <span className="hint">{S.flows.needsDecision(waiting.length)}</span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-overdue-fg">{error}</p>}
      <ul className="mt-3 space-y-2">
        {waiting.map((u) => {
          const person = people.find((p) => p.id === u.personId);
          const start = new Date(u.startsAt);
          const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(start);
          const startMin = minutesSinceMidnight(u.startsAt);
          const endMin = minutesSinceMidnight(u.endsAt);
          return (
            <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-card border border-border px-3 py-2">
              {person && <Avatar name={person.name} color={person.color} size={28} />}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">
                  {person?.name ?? ""} · {u.kind === "leave" ? S.flows.kindLeave : S.flows.kindBusy}
                </div>
                <div className="hint">
                  {dateKey === todayKey() ? "" : `${dateKey} · `}{fmtWallRange(startMin, endMin)}{u.note ? ` · ${u.note}` : ""}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={pendingId === u.id} onClick={() => decide(u.id, "approved")}><Check size={16} /> {S.flows.approve}</Button>
                <Button size="sm" variant="secondary" disabled={pendingId === u.id} onClick={() => decide(u.id, "rejected")}><X size={16} /> {S.flows.reject}</Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
