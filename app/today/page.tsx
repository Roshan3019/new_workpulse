import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { S } from "@/lib/strings";
import { people, tasks, workBlocks, unavailability, holidays, clients } from "@/lib/sample-data";
import { buildDay, currentBlock } from "@/features/schedule/day";
import { isOverdue } from "@/lib/rules";
import { fmtWallRange, minutesSinceMidnight, todayKey, toHHMM, nowISO } from "@/lib/time";
import { cn } from "@/lib/cn";
import { AssignButton } from "@/features/assign/assign-button";

export const metadata = { title: S.today.title };

export default function TodayPage() {
  const now = new Date();
  const dateKey = todayKey(now);
  const days = people.map((p) => buildDay(p, dateKey, workBlocks, unavailability, tasks, holidays));
  const nowMin = minutesSinceMidnight(nowISO());

  const freeNow = days.filter((d) => d.isWorkingDay && !d.leaveToday && d.free.some((f) => f.startMin <= nowMin && f.endMin > nowMin));
  const workingNow = days.filter((d) => d.isWorkingDay && currentBlock(d, now));
  const overdueTasks = tasks.filter((t) => isOverdue(t, now));
  const needsAction =
    overdueTasks.length > 0 ||
    unavailability.some((u) => u.approval === "pending") ||
    tasks.some((t) => t.status === "in_review") ||
    tasks.some((t) => t.status === "pending" && !workBlocks.some((b) => b.taskId === t.id));

  // free people first, then by name
  const ordered = [...days].sort((a, b) => {
    const af = freeNow.some((f) => f.person.id === a.person.id) ? 0 : 1;
    const bf = freeNow.some((f) => f.person.id === b.person.id) ? 0 : 1;
    return af - bf || a.person.name.localeCompare(b.person.name);
  });

  return (
    <AppShell role="admin">
      <PageHeader title={S.today.title}>
        <AssignButton />
      </PageHeader>

      {/* Counts */}
      <div className="mt-4 grid grid-cols-3 gap-3" role="list" aria-label="Today counts">
        <CountCard label={S.today.freeNow} value={freeNow.length} tone="free" />
        <CountCard label={S.today.workingNow} value={workingNow.length} tone="neutral" />
        <CountCard label={S.today.overdue} value={overdueTasks.length} tone="overdue" />
      </div>

      {needsAction && (
        <div className="mt-4 card px-4 py-3 text-sm" role="status">
          <span className="font-medium">{S.today.needsAction}: </span>
          <span className="text-secondary">
            {[
              overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : null,
              tasks.some((t) => t.status === "in_review") ? "1 review waiting" : null,
              unavailability.some((u) => u.approval === "pending") ? "1 leave request" : null,
              tasks.some((t) => t.status === "pending" && !workBlocks.some((b) => b.taskId === t.id)) ? "unscheduled tasks" : null,
            ].filter(Boolean).join(" · ")}
          </span>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {ordered.map((day) => (
          <PersonRow key={day.person.id} day={day} nowMin={nowMin} />
        ))}
      </div>
    </AppShell>
  );
}

function CountCard({ label, value, tone }: { label: string; value: number; tone: "free" | "overdue" | "neutral" }) {
  return (
    <div className={cn("card px-4 py-3", tone === "free" && "border-free-fg/20", tone === "overdue" && value > 0 && "border-overdue-fg/20")} role="listitem">
      <div className="text-[13px] text-secondary">{label}</div>
      <div className={cn("text-2xl font-semibold tabular-nums", tone === "free" && "text-free-fg", tone === "overdue" && value > 0 && "text-overdue-fg")}>{value}</div>
    </div>
  );
}

function PersonRow({ day, nowMin }: { day: ReturnType<typeof buildDay>; nowMin: number }) {
  const { person, isWorkingDay, leaveToday, isHoliday, items, free } = day;
  const now = currentBlock(day, new Date());
  const clientOf = (taskId: string) => clients.find((c) => c.id === tasks.find((t) => t.id === taskId)?.clientId);
  return (
    <section className="card p-4" aria-label={person.name}>
      <div className="flex items-center gap-3">
        <Avatar name={person.name} color={person.color} size={36} />
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate">{person.name}</div>
          <div className="hint truncate">
            {isHoliday ? S.today.holiday : leaveToday ? S.today.onLeave : !isWorkingDay ? S.today.offToday : now ? `${now.task?.title ?? "Working"} · ${S.today.until(fmtWallRange(now.startMin, now.endMin))}` : freeNowLabel(day, nowMin)}
          </div>
        </div>
      </div>

      {isWorkingDay && !leaveToday && !isHoliday && (
        <div className="mt-3 space-y-1.5">
          {now && (
            <div className="flex items-center gap-3 rounded-card bg-[#EAF0FF] px-3 py-2">
              <Badge status="in_progress" label={S.today.now} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{now.task?.title ?? "Work"}</span>
              {now.task && clientOf(now.task.id) && <span className="h-2 w-2 rounded-full shrink-0" style={{ background: clientOf(now.task.id)!.color }} aria-hidden />}
              <span className="hint shrink-0">{fmtWallRange(now.startMin, now.endMin)}</span>
            </div>
          )}
          {items.filter((i) => i !== now).map((item, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2">
              <span className="w-20 shrink-0 text-[13px] text-secondary tabular-nums">{fmtWallRange(item.startMin, item.endMin)}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
              {item.kind === "leave" && <Badge status="neutral" label={S.today.onLeave} />}
              {item.kind === "busy" && <Badge status="neutral" label="Busy" />}
            </div>
          ))}
          {free.filter((f) => f.endMin > nowMin).map((f, i) => (
            <div key={`free-${i}`} className="flex items-center gap-3 px-3 py-2 rounded-card border border-dashed border-free-fg/30 bg-free-bg/40">
              <Badge status="free" label={S.today.free} />
              <span className="text-sm text-free-fg tabular-nums">{fmtWallRange(f.startMin, f.endMin)}</span>
              <span className="flex-1" />
              <AssignButton prefill={{ personId: person.id, date: todayKey(), start: toHHMM(f.startMin), end: toHHMM(f.endMin) }} size="sm" variant="secondary">{S.today.assign}</AssignButton>
            </div>
          ))}
        </div>
      )}
      {leaveToday && <div className="mt-3"><Badge status="neutral" label={S.today.onLeave} /></div>}
      {isHoliday && <div className="mt-3"><Badge status="neutral" label={S.today.holiday} /></div>}
    </section>
  );
}

function freeNowLabel(day: ReturnType<typeof buildDay>, nowMin: number): string {
  const f = day.free.find((x) => x.startMin <= nowMin && x.endMin > nowMin);
  if (!f) return S.today.free;
  return `${S.today.free} ${fmtWallRange(f.startMin, f.endMin)}`;
}
