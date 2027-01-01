"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFocusTrap } from "@/components/use-focus-trap";
import { createPortal } from "react-dom";
import { X, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { useAssign, type AssignState } from "./assign-store";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspace, useWorkspaceContext } from "@/lib/data/workspace-context";
import { createHold, createTaskFromAssign } from "@/lib/data/mutations";
import { bookingSpan, busyFor, dayBounds, DAY_MS, findSlots, holdsFor, minutesInDay, rankPeople, scheduleProblem, schedulablePeople, toHHMM, validateBooking, type ConflictKind, type FoundSlot, type Span } from "@/lib/rules";
import { endAfter, fmtClockRange, fmtWallRange, hhmmToMin, istMidnightMs, TZ, todayKey } from "@/lib/time";
import type { Holiday, Person, Task, Unavailability, WorkBlock } from "@/lib/types";
import { cn } from "@/lib/cn";

const steps = [S.assign.stepWhat, S.assign.stepWhen, S.assign.stepWho];

/** Renders only when a studio workspace is loaded, so public pages (login) never touch workspace data. */
export function AssignPanel() {
  const { state } = useAssign();
  const { state: session } = useWorkspaceContext();
  if (!state.open || session.status !== "ready") return null;
  return <AssignPanelBody />;
}

function AssignPanelBody() {
  const { state, setState, close, reset } = useAssign();
  const ws = useWorkspace();
  const problem = assignProblem(state, ws);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, state.open);
  // Admin: keep the time as a hold instead of a booking. Holds take one person and any title.
  async function pencilIn() {
    setSaving(true);
    setSaveError(null);
    try {
      await createHold(
        { supabase: ws.supabase, studioId: ws.studioId, userId: ws.me.userId },
        { personId: state.personIds[0], dateKey: state.date, start: state.start, end: state.end, label: state.title }
      );
      await ws.refresh();
      close();
      reset();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : S.holds.gone);
    } finally {
      setSaving(false);
    }
  }
  async function create() {
    setSaving(true);
    setSaveError(null);
    try {
      await createTaskFromAssign({ supabase: ws.supabase, studioId: ws.studioId, userId: ws.me.userId }, state);
      await ws.refresh();
      close();
      reset();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not create the task.");
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") close(); }
    if (state.open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.open, close]);
  useEffect(() => {
    if (state.open) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
  }, [state.open]);

  if (!state.open) return null;
  return createPortal(
    <div ref={dialogRef} className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={S.assign.title}>
      <div className="absolute inset-0 bg-black/30" onClick={close} />
      {/* Drawer — floating layer: glass. The text area stays at least .92 opacity so it stays readable. */}
      <div className="absolute inset-0 md:inset-y-0 md:left-auto md:right-0 md:w-[480px] glass glass-text md:border-l border-border flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <header className="flex h-16 items-center justify-between border-b border-border px-4">
          <h2 className="text-heading">{S.assign.title}</h2>
          <button onClick={close} className="inline-flex h-control w-control items-center justify-center rounded-card text-secondary hover:bg-bg max-md:min-h-12 max-md:w-12" aria-label={S.taskPanel.close}><X size={20} aria-hidden="true" /></button>
        </header>
        <StepIndicator step={state.step} />
        <div className="flex-1 overflow-y-auto px-4 py-6">
          {state.step === 1 && <StepWhat />}
          {state.step === 2 && <StepWhen />}
          {state.step === 3 && <StepWho />}
          {saveError && <p role="alert" className="mt-4 text-body text-overdue-fg">{saveError}</p>}
          {state.step === 3 && problem && !saveError && <p role="status" className="mt-4 rounded-card bg-warn-bg px-4 py-3 text-caption text-warn-fg">{problem}</p>}
        </div>
        <footer className="flex items-center justify-between gap-4 border-t border-border px-4 py-4">
          {state.step > 1 ? (
            <Button variant="secondary" size="sm" onClick={() => setState({ step: (state.step - 1) as 1 | 2 | 3 })}><ChevronLeft size={16} aria-hidden="true" /> {S.assign.back}</Button>
          ) : <span />}
          {state.step < 3 ? (
            <Button size="sm" onClick={() => { if (state.step === 1 && !state.title.trim()) return; setState({ step: (state.step + 1) as 2 | 3 }); }}>
              {S.assign.next} <ChevronRight size={16} aria-hidden="true" />
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              {ws.isAdmin && state.personIds.length === 1 && (
                <Button variant="secondary" size="sm" onClick={pencilIn} disabled={saving || !state.title.trim()} title={S.holds.pencilInHelp}>
                  {S.holds.pencilIn}
                </Button>
              )}
              <Button size="sm" onClick={create} disabled={saving || !state.title.trim() || problem !== null}>
                <Check size={16} aria-hidden="true" /> {S.assign.create}
              </Button>
            </div>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}

function StepIndicator({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2 border-b border-border px-4 py-4" aria-label="Steps">
      {steps.map((label, i) => {
        const n = i + 1;
        const active = n === step;
        return (
          <li key={label} className={cn("flex items-center gap-2 text-caption", active ? "font-semibold text-ink" : "text-secondary")}>
            <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full text-caption", active ? "bg-primary text-white" : "bg-surface text-secondary")}>{n}</span>
            {label}
            {i < steps.length - 1 && <span className="h-px w-8 bg-border" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label block mb-2">{label}</span>
      {children}
      {hint && <span className="hint block mt-1">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full h-control rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary focus:border-primary max-md:min-h-12";

function StepWhat() {
  const { state, setState } = useAssign();
  const { clients, teams } = useWorkspace();
  return (
    <div className="space-y-4">
      <Field label={S.assign.titleLabel}>
        <input className={inputCls} value={state.title} onChange={(e) => setState({ title: e.target.value })} placeholder={S.assign.titlePlaceholder} autoFocus />
      </Field>
      <Field label={S.assign.clientLabel}>
        <input
          className={inputCls}
          list="assign-client-options"
          autoComplete="off"
          placeholder={S.assign.pickOrCreate}
          value={state.clientId ? (clients.find((c) => c.id === state.clientId)?.name ?? "") : state.newClientName}
          onChange={(e) => {
            const name = e.target.value;
            const match = clients.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
            setState({ clientId: match?.id ?? null, newClientName: match ? "" : name });
          }}
        />
        <datalist id="assign-client-options">
          {clients.map((c) => <option key={c.id} value={c.name} />)}
        </datalist>
      </Field>
      <Field label={S.assign.dueLabel}>
        <input type="date" className={inputCls} value={state.dueDate} onChange={(e) => setState({ dueDate: e.target.value })} />
      </Field>
      <details className="card p-6">
        <summary className="text-body font-medium cursor-pointer">Optional details</summary>
        <div className="mt-4 space-y-4">
          <Field label={S.assign.notesLabel}>
            <textarea className={cn(inputCls, "h-20 py-2")} value={state.notes} onChange={(e) => setState({ notes: e.target.value })} />
          </Field>
          <Field label={S.assign.priorityLabel}>
            <div className="flex gap-2">
              {(["normal", "urgent"] as const).map((p) => (
                <button key={p} type="button" onClick={() => setState({ priority: p })} className={cn("h-control px-4 rounded-card border text-body max-md:min-h-12", state.priority === p ? "border-primary bg-primary-soft text-primary" : "border-border text-secondary")}>
                  {p === "normal" ? S.assign.normal : S.assign.urgent}
                </button>
              ))}
            </div>
          </Field>
          <Field label={S.assign.teamLabel}>
            <select className={inputCls} value={state.teamId ?? ""} onChange={(e) => setState({ teamId: e.target.value || null })}>
              <option value="">{S.tasks.all}</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <label className="flex items-start gap-4">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={state.needsReview} onChange={(e) => setState({ needsReview: e.target.checked })} />
            <span>
              <span className="label block">{S.assign.needsReviewLabel}</span>
              <span className="hint block">{S.assign.needsReviewHelp}</span>
            </span>
          </label>
        </div>
      </details>
    </div>
  );
}

const HOUR_OPTIONS = [1, 2, 3, 4, 6, 8];
const DEFAULT_DURATION = 120;

function StepWhen() {
  const { state, setState } = useAssign();
  useEffect(() => {
    if (!state.date) setState({ date: todayKey() });
  }, [state.date, setState]);
  const durationMin = hhmmToMin(state.end) - hhmmToMin(state.start);
  const activeDuration = durationMin > 0 ? durationMin : DEFAULT_DURATION;
  // The highlighted "Hours needed" is whatever the start and end actually span.
  const selectedHours = HOUR_OPTIONS.find((h) => h * 60 === durationMin) ?? null;
  return (
    <div className="space-y-4">
      <Field label={S.assign.dateLabel}>
        <input type="date" className={inputCls} value={state.date} onChange={(e) => setState({ date: e.target.value })} />
      </Field>
      <FindTime durationMin={activeDuration} />
      <Field label={S.assign.hoursLabel}>
        <div className="flex flex-wrap gap-2">
          {HOUR_OPTIONS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={selectedHours === h}
              onClick={() => setState({ end: endAfter(state.start, h * 60) })}
              className={cn("h-control px-4 rounded-card border text-body max-md:min-h-12", selectedHours === h ? "border-primary bg-primary-soft text-primary" : "border-border text-secondary")}
            >
              {h}h
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={S.assign.startLabel}>
          <input
            type="time"
            step={900}
            className={inputCls}
            value={state.start}
            onChange={(e) => setState({ start: e.target.value, end: endAfter(e.target.value, activeDuration) })}
          />
        </Field>
        <Field label={S.assign.endLabel}><input type="time" step={900} className={inputCls} value={state.end} onChange={(e) => setState({ end: e.target.value })} /></Field>
      </div>
      <label className="flex items-center gap-4 card p-4">
        <input type="checkbox" className="h-5 w-5" checked={state.scheduleLater} onChange={(e) => setState({ scheduleLater: e.target.checked })} />
        <span className="text-body">{S.assign.scheduleLater}</span>
      </label>
    </div>
  );
}

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
const dayLongFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "short" });
const hoursText = (min: number) => S.assign.hoursUnit(String(min / 60));

/** Searches the earliest free slot of the chosen length. Filling the form is a suggestion; the user still confirms. */
function FindTime({ durationMin }: { durationMin: number }) {
  const { state, setState } = useAssign();
  const { people: allPeople, tasks, workBlocks, unavailability, holidays } = useWorkspace();
  const [personId, setPersonId] = useState("");
  const [results, setResults] = useState<FoundSlot[] | null>(null);

  // Results belong to the inputs they were found for; a change clears them.
  useEffect(() => { setResults(null); }, [durationMin, state.dueDate, personId]);

  function search() {
    const fromMs = Date.now();
    const untilMs = state.dueDate ? dayBounds(state.dueDate).end : fromMs + 14 * DAY_MS;
    const busyCache = new Map<string, ReturnType<typeof busyFor>>();
    const found = findSlots({
      people: allPeople,
      personIds: personId ? [personId] : [],
      holidayKeys: new Set(holidays.map((h) => h.date)),
      busyFor: (pid, dateKey) => {
        const key = `${pid}|${dateKey}`;
        let hit = busyCache.get(key);
        if (!hit) { hit = busyFor(pid, dateKey, workBlocks, unavailability, tasks); busyCache.set(key, hit); }
        return hit;
      },
      holdsFor: (pid, dateKey) => holdsFor(pid, dateKey, workBlocks),
      fromMs,
      untilMs,
      durationMs: durationMin * 60_000,
    });
    setResults(found);
  }

  function choose(slot: FoundSlot) {
    const startMin = minutesInDay(slot.start, slot.dateKey);
    const endMin = minutesInDay(slot.end, slot.dateKey);
    setState({ date: slot.dateKey, start: toHHMM(startMin), end: toHHMM(endMin), personIds: [slot.personId] });
  }

  const noSlotWhen = state.dueDate ? S.assign.beforeDate(dayLongFmt.format(new Date(istMidnightMs(state.dueDate) + 12 * 3_600_000))) : S.assign.inNextTwoWeeks;

  return (
    <div className="card p-6 space-y-4">
      <div>
        <p className="label">{S.assign.findTime}</p>
        <p className="hint mt-1">{S.assign.findTimeHelp}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label={S.assign.findPerson}>
          <select className={inputCls} value={personId} onChange={(e) => setPersonId(e.target.value)}>
            <option value="">{S.assign.anyone}</option>
            {schedulablePeople(allPeople).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Button variant="secondary" size="md" onClick={search}>{S.assign.findButton}</Button>
      </div>
      {results && results.length === 0 && (
        <p role="status" className="text-caption text-warn-fg bg-warn-bg rounded-card px-4 py-2">
          {S.assign.noSlot(hoursText(durationMin), noSlotWhen)}
        </p>
      )}
      {results && results.length > 0 && (
        <div>
          <p className="label mb-2">{S.assign.earliestSlots}</p>
          <ul className="space-y-2" aria-label={S.assign.earliestSlots}>
            {results.map((slot) => {
              const label = `${slot.personName}, ${dayFmt.format(new Date(istMidnightMs(slot.dateKey) + 12 * 3_600_000))}, ${fmtClockRange(minutesInDay(slot.start, slot.dateKey), minutesInDay(slot.end, slot.dateKey))}`;
              return (
                <li key={`${slot.personId}-${slot.start}`}>
                  <button
                    type="button"
                    onClick={() => choose(slot)}
                    className="w-full min-h-12 text-left rounded-card border border-border bg-surface px-4 py-2 text-body transition-colors duration-150 hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {label}
                    {slot.overHold && <span className="mt-0.5 block text-caption text-secondary">{S.holds.overHold(slot.overHold)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function conflictBadge(kind: ConflictKind | null): string {
  switch (kind) {
    case "hours": return S.assign.outsideHours;
    case "holiday": return S.assign.holidayBadge;
    case "off": return S.assign.dayOffBadge;
    case "clash": return S.assign.busyBadge;
    default: return S.assign.conflict;
  }
}

/** Why the Assign form cannot be saved yet, or null. Scheduling later never blocks. */
export function assignProblem(
  state: AssignState,
  data: { people: Person[]; tasks: Task[]; workBlocks: WorkBlock[]; unavailability: Unavailability[]; holidays: Holiday[] },
): string | null {
  if (!state.title.trim()) return "Give the task a name.";
  if (state.scheduleLater) return null;
  const dateKey = state.date || todayKey();
  const booking = bookingSpan(dateKey, hhmmToMin(state.start), hhmmToMin(state.end));
  const isHoliday = data.holidays.some((h) => h.date === dateKey);
  // Deactivated members cannot be picked: they are not in the schedulable list, so scheduleProblem rejects them.
  const people = schedulablePeople(data.people);
  const busyByPerson = new Map(people.map((p) => [p.id, busyFor(p.id, dateKey, data.workBlocks, data.unavailability, data.tasks)]));
  return scheduleProblem(people, state.personIds, dateKey, isHoliday, busyByPerson, booking);
}

function StepWho() {
  const { state, setState } = useAssign();
  const { people: allPeople, tasks, workBlocks, unavailability, holidays } = useWorkspace();
  const people = useMemo(() => schedulablePeople(allPeople), [allPeople]);
  const dateKey = state.date || todayKey();
  const isHoliday = holidays.some((h) => h.date === dateKey);
  const startMin = hhmmToMin(state.start);
  const endMin = hhmmToMin(state.end);
  const timeProblem = validateBooking(bookingSpan(dateKey, startMin, endMin), dateKey);

  const booking: Span = useMemo(() => bookingSpan(dateKey, startMin, endMin), [dateKey, startMin, endMin]);
  const busyByPerson = useMemo(
    () => new Map(people.map((p) => [p.id, busyFor(p.id, dateKey, workBlocks, unavailability, tasks)])),
    [dateKey, people, tasks, workBlocks, unavailability]
  );
  const ranked = useMemo(
    () => rankPeople(people, dateKey, isHoliday, busyByPerson, booking),
    [people, dateKey, isHoliday, busyByPerson, booking]
  );

  function toggle(id: string) {
    const next = state.personIds.includes(id) ? state.personIds.filter((x) => x !== id) : [...state.personIds, id];
    setState({ personIds: next });
  }

  return (
    <div className="space-y-4">
      <p className="hint">{S.assign.whoHelp}</p>
      {timeProblem && <p className="text-caption text-warn-fg bg-warn-bg rounded-card px-4 py-2">{timeProblem}</p>}
      <ul className="space-y-2">
        {ranked.map(({ person, free, conflict, kind }) => {
          const active = state.personIds.includes(person.id);
          return (
            <li key={person.id}>
              <button
                type="button"
                onClick={() => toggle(person.id)}
                className={cn("w-full min-h-16 text-left card px-4 py-4 flex items-center gap-4", active && "border-primary ring-1 ring-primary")}
                aria-pressed={active}
              >
                <span className="flex-1">
                  <span className="block text-body font-medium">{person.name}</span>
                  <span className={cn("block text-caption", free ? "text-free-fg" : "text-secondary")}>
                    {free ? `${S.assign.freeSlot} ${fmtWallRange(startMin, endMin)}` : conflict ?? S.assign.conflict}
                  </span>
                </span>
                {!free && <span className="text-caption text-warn-fg bg-warn-bg rounded-full px-2 py-0.5">{conflictBadge(kind)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {state.scheduleLater && <p className="hint">{S.assign.scheduleLater}</p>}
    </div>
  );
}
