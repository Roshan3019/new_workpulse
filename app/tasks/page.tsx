"use client";
import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { statusLabel } from "@/components/ui/badge";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { isOverdue, schedulablePeople } from "@/lib/rules";
import { formatTime } from "@/lib/time";
import { AssignButton } from "@/features/assign/assign-button";
import { TaskPanel } from "@/features/tasks/task-panel";
import { cn } from "@/lib/cn";
import type { Task, TaskStatus } from "@/lib/types";

/** Status tabs. Overdue is not a tab: it is a section above the list, shown only when it has tasks. */
const TABS: TaskStatus[] = ["pending", "in_progress", "in_review", "done"];

export default function TasksPage() {
  const { people, tasks, clients } = useWorkspace();
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<string>("all");
  const [client, setClient] = useState<string>("all");
  const [tab, setTab] = useState<TaskStatus>("pending");
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const now = new Date();
  const matches = (t: Task) => {
    if (person !== "all" && !t.assigneeIds.includes(person)) return false;
    if (client !== "all" && t.clientId !== client) return false;
    if (query && !`${t.title} ${clients.find((c) => c.id === t.clientId)?.name ?? ""}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  };
  // Overdue tasks are listed once, in the Overdue section; the status tabs show the rest.
  const overdue = tasks.filter((t) => isOverdue(t, now) && matches(t));
  const counts: Record<TaskStatus, number> = { pending: 0, in_progress: 0, in_review: 0, done: 0 };
  for (const t of tasks) if (!isOverdue(t, now)) counts[t.status] += 1;
  const list = tasks.filter((t) => t.status === tab && !isOverdue(t, now) && matches(t));

  function onTabKey(e: React.KeyboardEvent, index: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (index + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[next]);
    tabRefs.current[TABS[next]]?.focus();
  }

  return (
    <AppShell role="admin" adminOnly>
      <PageHeader title={S.tasks.title}>
        <AssignButton />
      </PageHeader>

      <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center">
        <input className="h-control rounded-card border border-border bg-surface px-4 text-body md:w-64 max-md:min-h-12" placeholder={S.tasks.search} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={S.tasks.search} />
        <select className="h-control rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" value={person} onChange={(e) => setPerson(e.target.value)} aria-label={S.tasks.person}>
          <option value="all">{S.tasks.all} · {S.tasks.person}</option>
          {schedulablePeople(people).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="h-control rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" value={client} onChange={(e) => setClient(e.target.value)} aria-label={S.tasks.client}>
          <option value="all">{S.tasks.all} · {S.tasks.client}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {/* All four status tabs fit a 360px screen: equal columns, labels wrap if needed. */}
      <div className="mt-6 grid grid-cols-4 border-b border-border" role="tablist" aria-label={S.tasks.title}>
        {TABS.map((t, i) => {
          const active = tab === t;
          return (
            <button
              key={t}
              ref={(el) => { tabRefs.current[t] = el; }}
              role="tab"
              id={`tab-${t}`}
              aria-selected={active}
              aria-controls="task-list"
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => onTabKey(e, i)}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 border-b-2 px-1 py-2 text-center text-caption font-medium leading-tight transition-colors duration-150 md:min-h-10 md:flex-row md:gap-2 md:px-4 md:py-0 md:text-body",
                active ? "border-primary text-primary" : "border-transparent text-secondary hover:text-ink",
              )}
            >
              <span>{statusLabel(t)}</span>
              <span className="tabular-nums">{counts[t]}</span>
            </button>
          );
        })}
      </div>

      {overdue.length > 0 && (
        <section className="mt-6" aria-labelledby="overdue-heading">
          <h2 id="overdue-heading" className="text-body font-semibold text-overdue-fg">
            {S.tasks.overdue} <span className="tabular-nums">{overdue.length}</span>
          </h2>
          <TaskRows tasks={overdue} clients={clients} people={people} now={now} onOpen={setOpenTask} className="mt-2" />
        </section>
      )}

      <div id="task-list" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6">
        {list.length === 0 ? (
          <p className="card px-6 py-8 text-center text-body text-secondary">{S.tasks.empty}</p>
        ) : (
          <TaskRows tasks={list} clients={clients} people={people} now={now} onOpen={setOpenTask} />
        )}
      </div>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </AppShell>
  );
}

/** Simple rows on one hairline-separated panel. The tab already says the status, so rows carry no status badge. */
function TaskRows({
  tasks,
  clients,
  people,
  now,
  onOpen,
  className,
}: {
  tasks: Task[];
  clients: { id: string; name: string; color: string }[];
  people: { id: string; name: string }[];
  now: Date;
  onOpen: (t: Task) => void;
  className?: string;
}) {
  return (
    <ul className={cn("card divide-y divide-border overflow-hidden", className)}>
      {tasks.map((t) => {
        const clientObj = clients.find((c) => c.id === t.clientId);
        const assignees = people.filter((p) => t.assigneeIds.includes(p.id));
        const when = t.dueAt ? `${S.tasks.due} ${formatTime(t.dueAt)}` : S.tasks.notScheduled;
        return (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onOpen(t)}
              className="flex min-h-14 w-full items-center gap-4 px-4 py-2 text-left hover:bg-bg max-md:min-h-16"
            >
              {clientObj && <span className="h-8 w-1 shrink-0 rounded-card" style={{ background: clientObj.color }} aria-hidden="true" />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-body font-medium">{t.title}</div>
                {/* Separate items, not dot-joined: the row's name is its visible text. */}
                <div className="hint flex min-w-0 flex-wrap gap-x-4">
                  <span>{clientObj?.name ?? S.tasks.noClient}</span>
                  <span>{assignees.map((a) => a.name).join(", ") || S.tasks.unassigned}</span>
                  <span>{when}</span>
                  {isOverdue(t, now) && <span className="font-medium text-overdue-fg">{S.tasks.overdue}</span>}
                </div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-secondary" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
