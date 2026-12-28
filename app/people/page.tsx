import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { S } from "@/lib/strings";
import { people, teams } from "@/lib/sample-data";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

export const metadata = { title: S.people.title };

export default function PeoplePage() {
  return (
    <AppShell role="admin">
      <PageHeader title={S.people.title}>
        <Button size="sm" variant="secondary">{S.people.invite}</Button>
      </PageHeader>
      <p className="hint mt-1 mb-4">{S.people.joinLink} · {S.people.active}: {people.filter((p) => p.active).length}</p>
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id} className="card flex items-center gap-3 px-4 py-3">
            <Avatar name={p.name} color={p.color} size={40} />
            <div className="min-w-0 flex-1">
              <div className="font-medium truncate">{p.name}</div>
              <div className="hint truncate">{p.email} · {p.role}{teams.filter((t) => p.teamIds.includes(t.id)).map((t) => t.name).join(", ")}</div>
            </div>
            <span className={p.active ? "text-free-fg text-[13px]" : "text-secondary text-[13px]"}>{p.active ? S.people.active : S.people.inactive}</span>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
