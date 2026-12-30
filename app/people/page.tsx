"use client";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { JoinRequestsCard } from "@/features/people/join-requests-card";

interface PendingInvite { id: string; email: string; role: string }

export default function PeoplePage() {
  const { people, teams, studio, isAdmin, me, supabase, studioId, refresh } = useWorkspace();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function loadInvites() {
    if (!isAdmin) return;
    const { data, error: err } = await supabase.from("invites").select("id, email, role").eq("studio_id", studioId).eq("status", "pending");
    if (err) return setError(err.message);
    setInvites((data ?? []) as PendingInvite[]);
  }
  useEffect(() => {
    void loadInvites();
    // loadInvites only reads studioId/isAdmin, which are the effect's deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, studioId]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    run(async () => {
      const { error: err } = await supabase.from("invites").insert({
        studio_id: studioId,
        email: email.trim().toLowerCase(),
        role,
        team_ids: teamIds,
        invited_by: me.userId,
      });
      if (err) throw err;
      setEmail("");
      setTeamIds([]);
      setNotice(S.people.inviteSent);
      await loadInvites();
    });
  }

  function revoke(id: string) {
    run(async () => {
      const { error: err } = await supabase.from("invites").update({ status: "revoked" }).eq("id", id);
      if (err) throw err;
      await loadInvites();
    });
  }

  function setActive(userId: string, active: boolean) {
    run(async () => {
      const { error: err } = await supabase
        .from("memberships")
        .update({ status: active ? "active" : "inactive" })
        .eq("studio_id", studioId)
        .eq("user_id", userId);
      if (err) throw err;
      await refresh();
    });
  }

  async function copyCode() {
    await navigator.clipboard?.writeText(studio.join_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const activeCount = people.filter((p) => p.active).length;

  return (
    <AppShell role={isAdmin ? "admin" : "member"}>
      <PageHeader title={S.people.title} />
      <p className="hint mt-1 mb-4 tabular-nums">{S.people.count(activeCount)}</p>
      {error && <p role="alert" className="mb-3 text-sm text-overdue-fg">{error}</p>}
      {notice && <p role="status" className="mb-3 text-sm text-free-fg">{notice}</p>}

      {isAdmin && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card p-5">
            <h2 className="font-semibold">{S.people.invite}</h2>
            <form onSubmit={sendInvite} className="mt-3 space-y-3">
              <input type="email" required className="h-11 w-full rounded-card border border-border px-3 text-base md:text-sm" placeholder={S.people.inviteEmail} aria-label={S.people.inviteEmail} value={email} onChange={(e) => setEmail(e.target.value)} />
              <div className="flex gap-2">
                {(["member", "admin"] as const).map((r) => (
                  <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} className={`h-11 flex-1 rounded-card border text-sm ${role === r ? "border-primary bg-[#EAF0FF] text-primary" : "border-border text-secondary"}`}>
                    {r === "member" ? S.people.member : S.people.admin}
                  </button>
                ))}
              </div>
              {teams.length > 0 && (
                <fieldset>
                  <legend className="label mb-1.5">{S.people.inviteTeams}</legend>
                  <div className="flex flex-wrap gap-2">
                    {teams.map((t) => (
                      <label key={t.id} className="inline-flex items-center gap-2 rounded-card border border-border px-3 h-9 text-sm">
                        <input type="checkbox" checked={teamIds.includes(t.id)} onChange={(e) => setTeamIds(e.target.checked ? [...teamIds, t.id] : teamIds.filter((x) => x !== t.id))} />
                        {t.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <Button type="submit" disabled={busy}>{S.people.sendInvite}</Button>
            </form>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">{S.people.joinLink}</h2>
            <div className="mt-3 flex items-center gap-3">
              <code className="rounded-card bg-bg px-3 py-2 text-sm tracking-widest">{studio.join_code}</code>
              <Button size="sm" variant="secondary" onClick={copyCode}>{copied ? S.people.copied : S.people.copyCode}</Button>
            </div>
            <h3 className="mt-6 text-sm font-medium">{S.people.pendingInvites}</h3>
            <ul className="mt-2 space-y-2">
              {invites.length === 0 && <li className="hint">{S.people.emptyInvites}</li>}
              {invites.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{inv.email} · {inv.role === "admin" ? S.people.admin : S.people.member}</span>
                  <Button size="sm" variant="ghost" onClick={() => revoke(inv.id)} disabled={busy}>{S.people.revoke}</Button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {isAdmin && <JoinRequestsCard />}

      <ul className="mt-4 space-y-2">
        {people.map((p) => {
          const teamNames = teams.filter((t) => p.teamIds.includes(t.id)).map((t) => t.name).join(", ");
          const isMe = p.id === me.userId;
          return (
            <li key={p.id} className="card flex items-center gap-3 px-4 py-3">
              <Avatar name={p.name} color={p.color} size={40} />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{p.name}{isMe && <span className="ml-2 text-[13px] text-secondary">{S.people.you}</span>}</div>
                <div className="hint truncate">{p.email} · {p.role === "member" ? S.people.member : S.people.admin} · {teamNames || S.people.noTeams}</div>
              </div>
              <span className={p.active ? "text-free-fg text-[13px]" : "text-secondary text-[13px]"}>{p.active ? S.people.active : S.people.inactive}</span>
              {isAdmin && !isMe && p.role !== "owner" && (
                <Button size="sm" variant="ghost" onClick={() => setActive(p.id, !p.active)} disabled={busy}>
                  {p.active ? S.people.deactivate : S.people.reactivate}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </AppShell>
  );
}
