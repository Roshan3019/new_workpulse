"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { AvatarStack } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { buildDay } from "@/features/schedule/day";
import { schedulablePeople } from "@/lib/rules";
import { DayGantt } from "@/features/calendar/day-gantt";
import { DayList } from "@/features/calendar/day-list";
import { TaskPanel } from "@/features/tasks/task-panel";
import { istMidnightMs, monthGrid, TZ, todayKey } from "@/lib/time";
import { AssignButton } from "@/features/assign/assign-button";
import { cn } from "@/lib/cn";
import type { Task } from "@/lib/types";

const longDateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarPage() {
  const { people, tasks, workBlocks, unavailability, holidays, teams, isAdmin } = useWorkspace();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selected, setSelected] = useState<string>(todayKey());
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [openTask, setOpenTask] = useState<Task | null>(null);

  const cells = monthGrid(cursor.y, cursor.m);
  const active = schedulablePeople(people);
  const filtered = active.filter((p) => (personFilter === "all" || p.id === personFilter) && (teamFilter === "all" || p.teamIds.includes(teamFilter)));
  const selectedDays = filtered.map((p) => buildDay(p, selected, workBlocks, unavailability, tasks, holidays));

  return (
    <AppShell role={isAdmin ? "admin" : "member"}>
      <PageHeader title={S.calendar.title}>
        <AssignButton prefill={{ date: selected }} />
      </PageHeader>

      <div className="mt-6 space-y-6">
        {/* Month */}
        <section className="card p-6 lg:max-w-4xl" aria-label={S.calendar.title}>
          <div className="flex items-center justify-between">
            <h2>{new Date(cursor.y, cursor.m, 1).toLocaleString("en-US", { month: "long", year: "numeric" })}</h2>
            <div className="flex gap-2">
              <button className="inline-flex h-control w-control items-center justify-center rounded-card text-secondary hover:bg-bg max-md:min-h-12 max-md:w-12" onClick={() => shiftMonth(setCursor, -1)} aria-label="Previous month"><ChevronLeft size={20} aria-hidden="true" /></button>
              <button className="inline-flex h-control w-control items-center justify-center rounded-card text-secondary hover:bg-bg max-md:min-h-12 max-md:w-12" onClick={() => shiftMonth(setCursor, 1)} aria-label="Next month"><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-2 text-center text-caption text-secondary">
            {WEEKDAYS.map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {cells.map((dateKey) => {
              const inMonth = Number(dateKey.slice(5, 7)) === cursor.m + 1;
              const isToday = dateKey === todayKey();
              const holiday = holidays.find((h) => h.date === dateKey);
              const dayPeople = filtered.map((p) => buildDay(p, dateKey, workBlocks, unavailability, tasks, holidays)).filter((d) => d.blocks.length > 0);
              const avatars = dayPeople.slice(0, 3);
              const extra = dayPeople.length - avatars.length;
              const isSelected = dateKey === selected;
              return (
                <button
                  key={dateKey}
                  onClick={() => setSelected(dateKey)}
                  aria-pressed={isSelected}
                  className={cn(
                    "relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-card py-2 text-body",
                    !inMonth && "text-secondary",
                    isSelected ? "bg-primary-soft text-primary ring-1 ring-primary" : "hover:bg-bg",
                    isToday && !isSelected && "font-semibold text-primary"
                  )}
                >
                  {/* The name is the readable date (with holiday and busy count); the number is shown. */}
                  <span className="sr-only">{`${longDateFmt.format(new Date(istMidnightMs(dateKey) + 12 * 3_600_000))}${holiday ? `, ${holiday.name}` : ""}${dayPeople.length ? `, ${S.calendar.peopleCount(dayPeople.length)}` : ""}`}</span>
                  <span aria-hidden="true">{Number(dateKey.slice(8, 10))}</span>
                  {holiday && <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-warn-fg" aria-hidden title={holiday.name} />}
                  {/* Avatars and dots are decorative: the button's name already says how many people are busy. */}
                  <span aria-hidden="true" className="hidden sm:flex items-center">
                    {avatars.length > 0 ? <AvatarStack people={avatars.map((d) => d.person)} max={3} size={20} /> : null}
                    {extra > 0 && <span className="text-caption text-secondary tabular-nums ml-1">{S.calendar.more(extra)}</span>}
                  </span>
                  <span aria-hidden="true" className="sm:hidden flex gap-1">{dayPeople.slice(0, 3).map((d) => <span key={d.person.id} className="h-1.5 w-1.5 rounded-full" style={{ background: d.person.color }} />)}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected day — horizontal Gantt timeline */}
        <section className="card p-6" aria-label="Selected day">
          {/* Date heading and "Assign on this date" stay together on every width. */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2>{new Date(selected + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}</h2>
              <p className="hint mt-1 hidden md:block">{S.calendar.timelineHint}</p>
            </div>
            <AssignButton prefill={{ date: selected }} variant="secondary" size="sm">{S.calendar.assignOnDate}</AssignButton>
          </div>
          <div className="mt-4 flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
            <select className="h-control flex-1 rounded-card border border-border bg-surface px-4 text-body lg:w-44 lg:flex-none max-md:min-h-12" value={personFilter} onChange={(e) => setPersonFilter(e.target.value)} aria-label={S.calendar.filterPerson}>
                <option value="all">{S.calendar.allPeople}</option>
              {active.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="h-control flex-1 rounded-card border border-border bg-surface px-4 text-body lg:w-40 lg:flex-none max-md:min-h-12" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} aria-label={S.calendar.filterTeam}>
              <option value="all">{S.calendar.allTeams}</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          <div className="mt-6">
            {filtered.length === 0 ? (
              <p className="hint">{S.calendar.emptyDay}</p>
            ) : (
              <>
                <div className="hidden md:block">
                  <DayGantt days={selectedDays} dateKey={selected} onTaskClick={setOpenTask} />
                </div>
                <div className="md:hidden">
                  <DayList days={selectedDays} onTaskClick={setOpenTask} />
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {openTask && <TaskPanel task={openTask} onClose={() => setOpenTask(null)} />}
    </AppShell>
  );
}

function shiftMonth(set: (fn: (c: { y: number; m: number }) => { y: number; m: number }) => void, n: number) {
  set((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
}
