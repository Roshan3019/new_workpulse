"use client";
import { useState } from "react";
import { Play, Check, Send, CalendarPlus, Sun } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { buildDay, currentBlock } from "@/features/schedule/day";
import { fmtWallRange, minutesSinceMidnight, nowISO, todayKey } from "@/lib/time";

export default function MyDayPage() {
  const { people, tasks, workBlocks, unavailability, holidays, clients, me: session } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [leave, setLeave] = useState(false);
  const me = people.find((p) => p.id === session.userId);
  const dateKey = todayKey();
  const now = new Date();
  const nowMin = minutesSinceMidnight(nowISO());
  if (!me) return <AppShell role="member"><p className="hint">{S.empty.general}</p></AppShell>;
  const day = buildDay(me, dateKey, workBlocks, unavailability, tasks, holidays);
  const current = currentBlock(day, now);
  const next = day.blocks.filter((b) => b.startMin >= nowMin && b !== current).sort((a, b) => a.startMin - b.startMin);
  const myTasks = tasks.filter((t) => t.assigneeIds.includes(me.id) && t.status !== "done");

  return (
    <AppShell role="member">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{S.myDay.title}</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setBusy((v) => !v)} aria-pressed={busy}><CalendarPlus size={16} /> {S.myDay.imBusy}</Button>
          <Button variant="secondary" size="sm" onClick={() => setLeave((v) => !v)} aria-pressed={leave}><Sun size={16} /> {S.myDay.requestLeave}</Button>
        </div>
      </div>
      {busy && <p className="hint mt-1">{S.myDay.busyHelp}</p>}
      {leave && <p className="hint mt-1">{S.myDay.leaveHelp}</p>}

      <section className="mt-4 card p-5" aria-label={S.myDay.current}>
        {current ? (
          <div>
            <Badge status="in_progress" label={S.myDay.current} />
            <h2 className="mt-2 text-2xl font-semibold">{current.task?.title ?? "Work"}</h2>
            <div className="mt-1 hint">{current.task ? clients.find((c) => c.id === current.task!.clientId)?.name ?? "" : ""} · {fmtWallRange(current.startMin, current.endMin)}</div>
            <div className="mt-4 flex gap-2">
              <Button size="sm"><Play size={16} /> {S.myDay.start}</Button>
              {current.task?.needsReview ? <Button size="sm" variant="secondary"><Send size={16} /> {S.myDay.sendReview}</Button> : <Button size="sm" variant="secondary"><Check size={16} /> {S.myDay.done}</Button>}
            </div>
          </div>
        ) : (
          <div>
            <Badge status="free" label={S.today.free} />
            <p className="mt-2 text-secondary">{S.myDay.empty}</p>
          </div>
        )}
      </section>

      {next.length > 0 && (
        <section className="mt-4">
          <h2 className="font-semibold mb-2">{S.myDay.nextUp}</h2>
          <ul className="space-y-2">
            {next.map((b, i) => (
              <li key={i} className="card px-4 py-3 flex items-center gap-3">
                <span className="w-24 shrink-0 text-[13px] text-secondary tabular-nums">{fmtWallRange(b.startMin, b.endMin)}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.label}</span>
                {b.task && <Badge status={b.task.status} label={S.status[b.task.status]} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-semibold mb-2">{S.myDay.myTasks}</h2>
        <ul className="space-y-2">
          {myTasks.length === 0 && <li className="card px-4 py-6 text-center text-secondary text-sm">{S.tasks.empty}</li>}
          {myTasks.map((t) => (
            <li key={t.id} className="card px-4 py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{t.title}</div>
                <div className="hint truncate">{clients.find((c) => c.id === t.clientId)?.name ?? "No client"}</div>
              </div>
              <Badge status={t.status} label={S.status[t.status]} />
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
