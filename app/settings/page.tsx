import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { S } from "@/lib/strings";
import { clients, holidays, people, teams } from "@/lib/sample-data";

export const metadata = { title: S.settings.title };

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-0"><div className="font-medium">{label}</div><div className="hint text-right">{value}</div></div>;
}

export default function SettingsPage() {
  const p = people[0];
  return (
    <AppShell role="admin">
      <PageHeader title={S.settings.title} />
      <div className="grid gap-4 mt-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold mb-2">{S.settings.workingHours}</h2>
          <Row label="Working days" value="Mon–Sat" />
          <Row label="Hours" value={`${p.workStart}–${p.workEnd} (Asia/Kolkata)`} />
          <Row label="Time step" value="15 minutes" />
        </section>
        <section className="card p-5">
          <h2 className="font-semibold mb-2">{S.settings.teams}</h2>
          {teams.map((t) => <Row key={t.id} label={t.name} value={`${people.filter((x) => x.teamIds.includes(t.id)).length} people`} />)}
        </section>
        <section className="card p-5">
          <h2 className="font-semibold mb-2">{S.settings.clients}</h2>
          <ul className="space-y-2">
            {clients.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2 border-b border-border last:border-0">
                <span className="h-3 w-3 rounded-full" style={{ background: c.color }} aria-hidden />
                <span className="font-medium">{c.name}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5">
          <h2 className="font-semibold mb-2">{S.settings.holidays}</h2>
          {holidays.map((h) => <Row key={h.id} label={h.name} value={h.date} />)}
        </section>
      </div>
    </AppShell>
  );
}
