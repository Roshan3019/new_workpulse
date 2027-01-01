"use client";
import { useState } from "react";
import type { Person, Team } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { timeHHMM } from "@/lib/data/mapping";
import { cn } from "@/lib/cn";

const inputCls = "h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12";

export default function SettingsPage() {
  const ws = useWorkspace();
  const { studio, studioId, supabase, isAdmin, teams, clients, holidays, refresh } = ws;
  const [name, setName] = useState(studio.name);
  const [days, setDays] = useState<number[]>(studio.working_days);
  const [start, setStart] = useState(timeHHMM(studio.work_start, "10:00"));
  const [end, setEnd] = useState(timeHHMM(studio.work_end, "19:00"));
  const [teamName, setTeamName] = useState("");
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientColor, setClientColor] = useState("#2F5BEA");
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(action: () => Promise<void>, ok?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (ok) setNotice(ok);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function toggleDay(d: number) {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));
  }

  function saveHours() {
    if (days.length === 0 || end <= start) return setError("Pick at least one day, and an end time after the start.");
    run(async () => {
      const { error: err } = await supabase
        .from("studios")
        .update({ name: name.trim() || studio.name, working_days: days, work_start: start, work_end: end })
        .eq("id", studioId);
      if (err) throw err;
    }, S.settings.saved);
  }

  function addTeam() {
    if (!teamName.trim()) return;
    run(async () => {
      const { error: err } = await supabase.from("teams").insert({ studio_id: studioId, name: teamName.trim() });
      if (err) throw err;
      setTeamName("");
    });
  }

  function setTeamMember(person: Person, team: Team, on: boolean) {
    run(async () => {
      if (!person.membershipId) throw new Error("This person is not a member of the studio yet.");
      if (on) {
        const { error: err } = await supabase
          .from("membership_teams")
          .insert({ membership_id: person.membershipId, team_id: team.id, studio_id: studioId });
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from("membership_teams")
          .delete()
          .eq("membership_id", person.membershipId)
          .eq("team_id", team.id);
        if (err) throw err;
      }
    });
  }

  function addClient() {
    if (!clientName.trim()) return;
    run(async () => {
      const { error: err } = await supabase.from("clients").insert({ studio_id: studioId, name: clientName.trim(), color: clientColor });
      if (err) throw err;
      setClientName("");
    });
  }

  function addHoliday() {
    if (!holidayName.trim() || !holidayDate) return;
    run(async () => {
      const { error: err } = await supabase.from("holidays").insert({ studio_id: studioId, date: holidayDate, name: holidayName.trim() });
      if (err) throw err;
      setHolidayName("");
      setHolidayDate("");
    });
  }

  function removeHoliday(id: string) {
    run(async () => {
      const { error: err } = await supabase.from("holidays").delete().eq("id", id);
      if (err) throw err;
    });
  }

  return (
    <AppShell role={isAdmin ? "admin" : "member"}>
      <PageHeader title={S.settings.title} />
      {!isAdmin && <p className="hint mt-2">{S.settings.adminOnly}</p>}
      {error && <p role="alert" className="mt-4 text-body text-overdue-fg">{error}</p>}
      {notice && <p role="status" className="mt-4 text-body text-free-fg">{notice}</p>}

      <div className="mt-6 space-y-6">
        <section className="card p-6" aria-labelledby="hours-heading">
          <h2 id="hours-heading" className="font-semibold">{S.settings.workingHours}</h2>
          <p className="hint mt-1">{S.settings.timezone}</p>
          <label className="mt-4 block">
            <span className="label mb-2 block">{S.settings.studioName}</span>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} disabled={!isAdmin} />
          </label>
          <fieldset className="mt-4">
            <legend className="label mb-2">{S.settings.workDays}</legend>
            <div className="flex flex-wrap gap-2">
              {S.settings.dayNames.map((label, d) => (
                <button key={label} type="button" disabled={!isAdmin} aria-pressed={days.includes(d)} onClick={() => toggleDay(d)} className={`h-control w-14 rounded-card border text-body disabled:opacity-60 max-md:min-h-12 ${days.includes(d) ? "border-primary bg-primary-soft text-primary" : "border-border text-secondary"}`}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:max-w-sm">
            <label className="block"><span className="label mb-2 block">{S.settings.from}</span><input type="time" step={900} className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} disabled={!isAdmin} /></label>
            <label className="block"><span className="label mb-2 block">{S.settings.to}</span><input type="time" step={900} className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} disabled={!isAdmin} /></label>
          </div>
          {isAdmin && <Button className="mt-6" onClick={saveHours} loading={busy}>{S.settings.save}</Button>}
        </section>

        <section className="card p-6" aria-labelledby="teams-heading">
          <h2 id="teams-heading" className="font-semibold">{S.settings.teams}</h2>
          <ul className="mt-4">
            {teams.length === 0 && <li className="hint py-4">{S.settings.none}</li>}
            {teams.map((t) => {
              const members = ws.people.filter((p) => p.teamIds.includes(t.id));
              const open = openTeamId === t.id;
              return (
                <li key={t.id} className="border-b border-border py-4 text-body last:border-0">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-medium">{t.name}</span>
                    <span className="flex items-center gap-4">
                      <span className="hint">{S.settings.teamPeople(members.length)}</span>
                      {isAdmin && (
                        <button
                          type="button"
                          className="min-h-10 text-body text-primary hover:underline max-md:min-h-12"
                          aria-expanded={open}
                          onClick={() => setOpenTeamId(open ? null : t.id)}
                        >
                          {open ? S.settings.doneMembers : S.settings.manageMembers}
                        </button>
                      )}
                    </span>
                  </div>
                  {open && isAdmin && (
                    <ul className="mt-4 space-y-1 rounded-card bg-bg p-2" aria-label={S.settings.membersOf(t.name)}>
                      {ws.people.length === 0 && <li className="hint px-1 py-1">{S.settings.none}</li>}
                      {ws.people.map((p) => {
                        const checked = p.teamIds.includes(t.id);
                        return (
                          <li key={p.id}>
                            <label className="flex min-h-12 items-center gap-4 rounded-card px-4 py-2 hover:bg-surface">
                              <input
                                type="checkbox"
                                className="h-5 w-5"
                                checked={checked}
                                disabled={busy || !p.membershipId}
                                onChange={(e) => setTeamMember(p, t, e.target.checked)}
                              />
                              <span className="flex-1">{p.name}</span>
                              {!p.active && <span className="hint">{S.settings.inactive}</span>}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {isAdmin && (
            <div className="mt-4 flex flex-wrap gap-2">
              <input className={cn(inputCls, "min-w-48 flex-1")} placeholder={S.settings.newTeam} aria-label={S.settings.newTeam} value={teamName} onChange={(e) => setTeamName(e.target.value)} />
              <Button variant="secondary" onClick={addTeam} disabled={busy || !teamName.trim()}>{S.settings.addTeam}</Button>
            </div>
          )}
        </section>

        <section className="card p-6" aria-labelledby="clients-heading">
          <h2 id="clients-heading" className="font-semibold">{S.settings.clients}</h2>
          <ul className="mt-4">
            {clients.length === 0 && <li className="hint py-4">{S.settings.none}</li>}
            {clients.map((c) => (
              <li key={c.id} className="flex min-h-16 items-center gap-4 border-b border-border py-4 text-body last:border-0">
                <span className="h-3 w-3 rounded-full" style={{ background: c.color }} aria-hidden />
                <span className="font-medium">{c.name}</span>
              </li>
            ))}
          </ul>
          {isAdmin && (
            <div className="mt-4 flex flex-wrap gap-2">
              <input className={cn(inputCls, "min-w-48 flex-1")} placeholder={S.settings.newClient} aria-label={S.settings.newClient} value={clientName} onChange={(e) => setClientName(e.target.value)} />
              <input type="color" aria-label={S.settings.clientColour} className="h-control w-12 rounded-card border border-border bg-surface p-1 max-md:min-h-12" value={clientColor} onChange={(e) => setClientColor(e.target.value)} />
              <Button variant="secondary" onClick={addClient} disabled={busy || !clientName.trim()}>{S.settings.addClient}</Button>
            </div>
          )}
        </section>

        <section className="card p-6" aria-labelledby="holidays-heading">
          <h2 id="holidays-heading" className="font-semibold">{S.settings.holidays}</h2>
          <ul className="mt-4">
            {holidays.length === 0 && <li className="hint py-4">{S.settings.none}</li>}
            {holidays.map((h) => (
              <li key={h.id} className="flex min-h-16 items-center justify-between gap-4 border-b border-border py-4 text-body last:border-0">
                <span className="font-medium">{h.name}</span>
                <span className="hint flex items-center gap-4">
                  {h.date}
                  {isAdmin && <button className="min-h-10 text-caption text-overdue-fg underline max-md:min-h-12" onClick={() => removeHoliday(h.id)} disabled={busy}>{S.settings.remove}</button>}
                </span>
              </li>
            ))}
          </ul>
          {isAdmin && (
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
              <input className={inputCls} placeholder={S.settings.newHoliday} aria-label={S.settings.newHoliday} value={holidayName} onChange={(e) => setHolidayName(e.target.value)} />
              <input type="date" className={inputCls} aria-label={S.settings.holidayDate} value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} />
              <Button variant="secondary" onClick={addHoliday} disabled={busy || !holidayName.trim() || !holidayDate}>{S.settings.addHoliday}</Button>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
