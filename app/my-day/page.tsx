"use client";
import { useState } from "react";
import { Play, Check, Send, CalendarPlus, Sun } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { fileUnavailability, setTaskStatus } from "@/lib/data/mutations";
import { buildDay, currentBlock } from "@/features/schedule/day";
import type { Task, TaskStatus, Unavailability } from "@/lib/types";
import { fmtWall, fmtWallRange, minutesSinceMidnight, nowISO, todayKey, wallMinutesToISO } from "@/lib/time";

type FormKind = "leave" | "busy";

/** Quarter-hour options for the whole day, in Asia/Kolkata wall time. */
const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => i * 15);

export default function MyDayPage() {
  const ws = useWorkspace();
  const { people, tasks, workBlocks, unavailability, holidays, clients, me: session, supabase, studioId } = ws;
  const [form, setForm] = useState<FormKind | null>(null);
  const [formDate, setFormDate] = useState(todayKey());
  const [fromMin, setFromMin] = useState(600);
  const [toMin, setToMin] = useState(660);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyTask, setBusyTask] = useState<string | null>(null);

  const me = people.find((p) => p.id === session.userId);
  const dateKey = todayKey();
  const now = new Date();
  const nowMin = minutesSinceMidnight(nowISO());
  if (!me) return <AppShell role="member"><p className="hint">{S.empty.general}</p></AppShell>;

  const day = buildDay(me, dateKey, workBlocks, unavailability, tasks, holidays);
  const current = currentBlock(day, now);
  // The hero is what matters right now: the current block, or the next one if nothing is running.
  const upcoming = day.blocks.filter((b) => b.startMin >= nowMin && b !== current).sort((a, b) => a.startMin - b.startMin);
  const hero = current ?? upcoming[0] ?? null;
  const rest = current ? upcoming : upcoming.slice(1);
  const heroTask = hero?.task;
  const heroClient = heroTask ? clients.find((c) => c.id === heroTask.clientId)?.name : undefined;
  // One primary action for the hero task only.
  const heroAction: { to: TaskStatus; label: string; icon: React.ReactNode } | null =
    heroTask?.status === "pending" ? { to: "in_progress", label: S.myDay.start, icon: <Play size={18} /> } :
    heroTask?.status === "in_progress"
      ? heroTask.needsReview
        ? { to: "in_review", label: S.myDay.sendReview, icon: <Send size={18} /> }
        : { to: "done", label: S.myDay.done, icon: <Check size={18} /> }
      : null;
  const myTasks = tasks.filter((t) => t.assigneeIds.includes(me.id) && t.status !== "done");
  const myRequests = unavailability
    .filter((u) => u.personId === me.id)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const ctx = { supabase, studioId, userId: session.userId };

  async function move(task: Task, status: TaskStatus) {
    setError(null);
    setBusyTask(task.id);
    try {
      await setTaskStatus(ctx, task, status, me!.name, S.status[status]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the task.");
    } finally {
      setBusyTask(null);
    }
  }

  /** Done goes to In review first when the task needs review. */
  function finishStatus(task: Task): TaskStatus {
    return task.needsReview ? "in_review" : "done";
  }

  async function submitRequest(kind: FormKind) {
    setError(null);
    setNotice(null);
    if (formDate < todayKey()) return setError(S.flows.pastDate);
    if (toMin <= fromMin) return setError(S.flows.endAfterStart);
    try {
      await fileUnavailability(ctx, {
        kind,
        startsAt: wallMinutesToISO(formDate, fromMin),
        endsAt: wallMinutesToISO(formDate, toMin),
        note,
      });
      setNotice(S.flows.requestSent);
      setForm(null);
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request.");
    }
  }

  return (
    <AppShell role="member">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-title tracking-tight">{S.myDay.title}</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setForm(form === "busy" ? null : "busy")} aria-pressed={form === "busy"}><CalendarPlus size={16} aria-hidden="true" /> {S.myDay.imBusy}</Button>
          <Button variant="secondary" size="sm" onClick={() => setForm(form === "leave" ? null : "leave")} aria-pressed={form === "leave"}><Sun size={16} aria-hidden="true" /> {S.myDay.requestLeave}</Button>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 text-body text-overdue-fg">{error}</p>}
      {notice && <p role="status" className="mt-4 text-body text-free-fg">{notice}</p>}

      {form && (
        <section className="mt-6 card p-6" aria-label={form === "leave" ? S.flows.leaveTitle : S.flows.busyTitle}>
          <h2>{form === "leave" ? S.flows.leaveTitle : S.flows.busyTitle}</h2>
          <p className="hint mt-1">{form === "leave" ? S.myDay.leaveHelp : S.myDay.busyHelp} {S.flows.timesHelp}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="label mb-1.5 block">{S.flows.requestDate}</span>
              <input type="date" min={todayKey()} value={formDate} onChange={(e) => setFormDate(e.target.value)} className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" />
            </label>
            <label className="block">
              <span className="label mb-1.5 block">{S.flows.requestFrom}</span>
              <select value={fromMin} onChange={(e) => setFromMin(Number(e.target.value))} className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12">
                {TIME_OPTIONS.map((m) => <option key={m} value={m}>{fmtWall(m)}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label mb-1.5 block">{S.flows.requestTo}</span>
              <select value={toMin} onChange={(e) => setToMin(Number(e.target.value))} className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12">
                {TIME_OPTIONS.filter((m) => m > 0).map((m) => <option key={m} value={m}>{fmtWall(m)}</option>)}
              </select>
            </label>
          </div>
          <label className="mt-4 block">
            <span className="label mb-2 block">{S.flows.requestNote}</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" />
          </label>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => submitRequest(form)}>{S.flows.sendRequest}</Button>
            <Button size="sm" variant="ghost" onClick={() => setForm(null)}>{S.flows.cancelForm}</Button>
          </div>
        </section>
      )}

      {/* Hero: the current or next task, large, with one primary action. */}
      <section className="mt-6 card p-6" aria-label={current ? S.myDay.current : S.myDay.nextUp}>
        {hero ? (
          <div>
            <p className="text-caption font-medium text-secondary">{current ? S.myDay.current : S.myDay.nextUp}</p>
            <h2 className="mt-2 text-title font-semibold leading-tight">{hero.label}</h2>
            <p className="mt-2 hint">
              {heroClient ? `${heroClient} · ` : ""}{fmtWallRange(hero.startMin, hero.endMin)}
            </p>
            {heroTask && heroAction && (
              <div className="mt-6">
                <Button size="lg" disabled={busyTask === heroTask.id} onClick={() => move(heroTask, heroAction.to)}>
                  {heroAction.icon} {heroAction.label}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div>
            <p className="text-caption font-medium text-secondary">{S.today.free}</p>
            <p className="mt-2 text-body text-secondary">{S.myDay.empty}</p>
          </div>
        )}
      </section>

      {rest.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-4 font-semibold">{S.myDay.nextUp}</h2>
          <ul className="card divide-y divide-border overflow-hidden">
            {rest.map((b, i) => (
              <li key={i} className="flex min-h-12 items-center gap-4 px-4 py-3 max-md:min-h-16">
                <span className="w-32 shrink-0 text-caption text-secondary tabular-nums">{fmtWallRange(b.startMin, b.endMin)}</span>
                <span className="min-w-0 flex-1 truncate text-body font-medium">{b.label}</span>
                {b.task && <Badge status={b.task.status} label={S.status[b.task.status]} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-semibold mb-4">{S.myDay.myTasks}</h2>
        <ul className="space-y-2">
          {myTasks.length === 0 && <li className="card px-6 py-8 text-center text-body text-secondary">{S.tasks.empty}</li>}
          {myTasks.map((t) => (
            <li key={t.id} className="card px-4 py-4 flex flex-wrap items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="truncate text-body font-medium">{t.title}</div>
                <div className="hint truncate">{clients.find((c) => c.id === t.clientId)?.name ?? "No client"}</div>
              </div>
              <Badge status={t.status} label={S.status[t.status]} />
              {t.status === "pending" && (
                <Button size="sm" variant="secondary" disabled={busyTask === t.id} onClick={() => move(t, "in_progress")}><Play size={16} aria-hidden="true" /> {S.myDay.start}</Button>
              )}
              {t.status === "in_progress" && (
                <Button size="sm" variant="secondary" disabled={busyTask === t.id} onClick={() => move(t, finishStatus(t))}>
                  {t.needsReview ? <><Send size={16} aria-hidden="true" /> {S.myDay.sendReview}</> : <><Check size={16} aria-hidden="true" /> {S.myDay.done}</>}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="font-semibold mb-4">{S.flows.myRequests}</h2>
        <ul className="space-y-2">
          {myRequests.length === 0 && <li className="card px-6 py-8 text-center text-body text-secondary">{S.flows.noMyRequests}</li>}
          {myRequests.map((u) => (
            <RequestRow key={u.id} u={u} />
          ))}
        </ul>
      </section>
    </AppShell>
  );
}

function RequestRow({ u }: { u: Unavailability }) {
  const label = u.kind === "leave" ? S.flows.kindLeave : S.flows.kindBusy;
  const state =
    u.approval === "approved" ? { status: "free" as const, text: S.flows.approvedLabel } :
    u.approval === "rejected" ? { status: "overdue" as const, text: S.flows.rejectedLabel } :
    { status: "neutral" as const, text: S.flows.waiting };
  return (
    <li className="card px-4 py-4 flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-body font-medium">{label}</div>
        <div className="hint">{formatWhen(u.startsAt, u.endsAt)}{u.note ? ` · ${u.note}` : ""}</div>
      </div>
      <Badge status={state.status} label={state.text} />
    </li>
  );
}

function formatWhen(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
  const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  return `${dayFmt.format(s)} · ${timeFmt.format(s)}–${timeFmt.format(e)}`;
}
