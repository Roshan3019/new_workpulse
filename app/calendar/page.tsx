"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarStack } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { people, tasks, workBlocks, unavailability, holidays, clients, teams } from "@/lib/sample-data";
import { buildDay } from "@/features/schedule/day";
import { fmtWallRange, monthGrid, todayKey } from "@/lib/time";
import { AssignButton } from "@/features/assign/assign-button";
import { cn } from "@/lib/cn";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarPage() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selected, setSelected] = useState<string>(todayKey());
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");

  const cells = monthGrid(cursor.y, cursor.m);
  const filtered = people.filter((p) => (personFilter === "all" || p.id === personFilter) && (teamFilter === "all" || p.teamIds.includes(teamFilter)));

  return (
    <AppShell role="admin">
      <PageHeader title={S.calendar.title}>
        <AssignButton prefill={{ date: selected }} />
      </PageHeader>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* Month */}
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{new Date(cursor.y, cursor.m, 1).toLocaleString("en-US", { month: "long", year: "numeric" })}</h2>
            <div className="flex gap-1">
              <button className="touch-target inline-flex items-center justify-center rounded-card text-secondary hover:bg-bg" onClick={() => shiftMonth(setCursor, -1)} aria-label="Previous month"><ChevronLeft size={20} /></button>
              <button className="touch-target inline-flex items-center justify-center rounded-card text-secondary hover:bg-bg" onClick={() => shiftMonth(setCursor, 1)} aria-label="Next month"><ChevronRight size={20} /></button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[13px] text-secondary">
            {WEEKDAYS.map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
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
                  aria-label={`${dateKey}${holiday ? `, ${holiday.name}` : ""}`}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1 rounded-card py-2 text-sm min-h-[64px] touch-target",
                    !inMonth && "opacity-40",
                    isSelected ? "bg-[#EAF0FF] text-primary ring-1 ring-primary" : "hover:bg-bg",
                    isToday && !isSelected && "font-semibold text-primary"
                  )}
                >
                  <span>{Number(dateKey.slice(8, 10))}</span>
                  {holiday && <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-warn-fg" aria-hidden title={holiday.name} />}
                  <span className="hidden sm:flex items-center">
                    {avatars.length > 0 ? <AvatarStack people={avatars.map((d) => d.person)} max={3} size={20} /> : null}
                    {extra > 0 && <span className="text-[11px] text-secondary ml-1">{S.calendar.more(extra)}</span>}
                  </span>
                  {/* Phone dots */}
                  <span className="sm:hidden flex gap-0.5">{dayPeople.slice(0, 3).map((d) => <span key={d.person.id} className="h-1.5 w-1.5 rounded-full" style={{ background: d.person.color }} />)}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Day detail */}
        <section className="card p-4" aria-label="Selected day">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{new Date(selected + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}</h2>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <select className="h-11 rounded-card border border-border px-3 text-sm" value={personFilter} onChange={(e) => setPersonFilter(e.target.value)} aria-label={S.calendar.filterPerson}>
              <option value="all">{S.calendar.allPeople}</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="h-11 rounded-card border border-border px-3 text-sm" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} aria-label={S.calendar.filterTeam}>
              <option value="all">{S.calendar.allTeams}</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="mt-4 space-y-3">
            {filtered.length === 0 && <p className="hint">{S.calendar.emptyDay}</p>}
            {filtered.map((p) => {
              const day = buildDay(p, selected, workBlocks, unavailability, tasks, holidays);
              if (day.blocks.length === 0 && day.free.length === 0) return null;
              return (
                <div key={p.id} className="flex gap-3">
                  <Avatar name={p.name} color={p.color} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{p.name}</div>
                    {day.isHoliday ? <div className="hint">{S.calendar.holidayMark}</div> : day.leaveToday ? <div className="hint">{S.today.onLeave}</div> : (
                      <ul className="mt-1 space-y-1">
                        {day.blocks.map((b, i) => (
                          <li key={i} className="flex items-center gap-2 text-[13px]">
                            <span className="w-24 shrink-0 text-secondary tabular-nums">{fmtWallRange(b.startMin, b.endMin)}</span>
                            <span className="truncate">{b.label}</span>
                            {b.task && clients.find((c) => c.id === b.task!.clientId) && <span className="h-2 w-2 rounded-full shrink-0" style={{ background: clients.find((c) => c.id === b.task!.clientId)!.color }} aria-hidden />}
                          </li>
                        ))}
                        {day.free.map((f, i) => (
                          <li key={`f-${i}`} className="flex items-center gap-2 text-[13px] text-free-fg">
                            <span className="w-24 shrink-0 tabular-nums">{fmtWallRange(f.startMin, f.endMin)}</span>
                            <Badge status="free" label={S.today.free} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
            {filtered.every((p) => { const d = buildDay(p, selected, workBlocks, unavailability, tasks, holidays); return d.blocks.length === 0 && d.free.length === 0; }) && (
              <p className="hint">{S.calendar.emptyDay}</p>
            )}
          </div>
          <div className="mt-4">
            <AssignButton prefill={{ date: selected }} variant="secondary" size="sm">{S.calendar.assignOnDate}</AssignButton>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function shiftMonth(set: (fn: (c: { y: number; m: number }) => { y: number; m: number }) => void, n: number) {
  set((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
}
