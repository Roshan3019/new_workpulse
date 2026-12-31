"use client";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { Badge, statusLabel } from "@/components/ui/badge";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { isOverdue, schedulablePeople } from "@/lib/rules";
import { formatTime } from "@/lib/time";
import { AssignButton } from "@/features/assign/assign-button";
import { TaskPanel } from "@/features/tasks/task-panel";
import { cn } from "@/lib/cn";
import type { Task, TaskStatus } from "@/lib/types";

type Tab = "overdue" | TaskStatus;

export default function TasksPage() {
  const { people, tasks, clients } = useWorkspace();
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<string>("all");
  const [client, setClient] = useState<string>("all");
  const [tab, setTab] = useState<Tab>("pending");
  const [openTask, setOpenTask] = useState<Task | null>(null);

  const now = new Date();
  const counts = useMemo(() => ({
    overdue: tasks.filter((t) => isOverdue(t, now)).length,
    pending: tasks.filter((t) => t.status === "pending").length,
    in_progress: tasks.filter((t) => t.status === "in_progress").length,
    in_review: tasks.filter((t) => t.status === "in_review").length,
    done: tasks.filter((t) => t.status === "done").length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tasks]);

  const list = tasks.filter((t) => {
    if (tab === "overdue") return isOverdue(t, now);
    if (t.status !== tab) return false;
    if (person !== "all" && !t.assigneeIds.includes(person)) return false;
    if (client !== "all" && t.clientId !== client) return false;
    if (query && !`${t.title} ${clients.find((c) => c.id === t.clientId)?.name ?? ""}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <AppShell role="admin" adminOnly>
      <PageHeader title={S.tasks.title}>
        <AssignButton />
      </PageHeader>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
        <input className="h-11 rounded-card border border-border px-3 text-base md:text-sm md:w-64" placeholder={S.tasks.search} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={S.tasks.search} />
        <select className="h-11 rounded-card border border-border px-3 text-base md:text-sm" value={person} onChange={(e) => setPerson(e.target.value)} aria-label={S.tasks.person}>
          <option value="all">{S.tasks.all} · {S.tasks.person}</option>
          {schedulablePeople(people).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="h-11 rounded-card border border-border px-3 text-base md:text-sm" value={client} onChange={(e) => setClient(e.target.value)} aria-label={S.tasks.client}>
          <option value="all">{S.tasks.all} · {S.tasks.client}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-border" role="tablist" aria-label="Task status">
        {(["overdue", "pending", "in_progress", "in_review", "done"] as Tab[]).map((t) => {
          const label = t === "overdue" ? S.tasks.overdue : statusLabel(t);
          const active = tab === t;
          return (
            <button key={t} role="tab" aria-selected={active} onClick={() => setTab(t)} className={cn("px-4 h-11 text-sm font-medium whitespace-nowrap border-b-2 -mb-px", active ? "border-primary text-primary" : "border-transparent text-secondary hover:text-ink")}>
              {label} <span className="ml-1 text-[13px] text-secondary tabular-nums">{counts[t]}</span>
            </button>
          );
        })}
      </div>

      <ul className="mt-3 space-y-2">
        {list.length === 0 && <li className="card px-4 py-8 text-center text-secondary text-sm">{tab === "overdue" ? S.tasks.emptyOverdue : S.tasks.empty}</li>}
        {list.map((t) => {
          const clientObj = clients.find((c) => c.id === t.clientId);
          const assignees = people.filter((p) => t.assigneeIds.includes(p.id));
          return (
            <li key={t.id}>
              <button onClick={() => setOpenTask(t)} className="w-full text-left card px-4 py-3 hover:border-primary/40 focus-visible:border-primary">
                <div className="flex items-center gap-3">
                  {clientObj && <span className="h-8 w-1 rounded-full shrink-0" style={{ background: clientObj.color }} aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{t.title}</div>
                    <div className="hint truncate">
                      {clientObj?.name ?? "No client"} · {assignees.map((a) => a.name).join(", ") || "Unassigned"}
                      {t.dueAt ? ` · ${S.tasks.due} ${formatTime(t.dueAt)}` : ` · ${S.tasks.notScheduled}`}
                    </div>
                  </div>
                  <Badge status={isOverdue(t, now) ? "overdue" : t.status} label={statusLabel(isOverdue(t, now) ? "overdue" : t.status)} />
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </AppShell>
  );
}
