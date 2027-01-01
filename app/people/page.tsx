"use client";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/illustration";
import { cn } from "@/lib/cn";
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
  const [inviteOpen, setInviteOpen] = useState(false);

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
  const inputCls = "h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12";

  return (
    <AppShell role={isAdmin ? "admin" : "member"}>
      <PageHeader title={S.people.title}>
        {isAdmin && (
          <Button variant={inviteOpen ? "secondary" : "primary"} onClick={() => setInviteOpen((v) => !v)} aria-expanded={inviteOpen} aria-controls="invite-panel">
            {inviteOpen ? S.people.closeInvite : S.people.invite}
          </Button>
        )}
      </PageHeader>
      <p className="hint mt-1 tabular-nums">{S.people.count(activeCount)}</p>
      {error && <p role="alert" className="mt-4 text-body text-overdue-fg">{error}</p>}
      {notice && <p role="status" className="mt-4 text-body text-free-fg">{notice}</p>}

      {/* Invite opens on demand. */}
      {isAdmin && inviteOpen && (
        <section id="invite-panel" className="card mt-6 p-6" aria-labelledby="invite-heading">
          <h2 id="invite-heading" className="font-semibold">{S.people.invite}</h2>
          <form onSubmit={sendInvite} className="mt-4 space-y-4">
            <label className="block">
              <span className="label mb-2 block">{S.people.inviteEmail}</span>
              <input type="email" required className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </label>
            <fieldset>
              <legend className="label mb-2">{S.people.role}</legend>
              <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
                {(["member", "admin"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={role === r}
                    onClick={() => setRole(r)}
                    className={cn(
                      "h-control rounded-card border text-body transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 max-md:min-h-12",
                      role === r ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-secondary hover:bg-bg",
                    )}
                  >
                    {r === "member" ? S.people.member : S.people.admin}
                  </button>
                ))}
              </div>
            </fieldset>
            {teams.length > 0 && (
              <fieldset>
                <legend className="label mb-2">{S.people.inviteTeams}</legend>
                <div className="flex flex-wrap gap-2">
                  {teams.map((t) => (
                    <label key={t.id} className="inline-flex h-control items-center gap-2 rounded-card border border-border px-4 text-body hover:bg-bg max-md:min-h-12">
                      <input type="checkbox" className="h-5 w-5" checked={teamIds.includes(t.id)} onChange={(e) => setTeamIds(e.target.checked ? [...teamIds, t.id] : teamIds.filter((x) => x !== t.id))} />
                      {t.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" loading={busy}>{S.people.sendInvite}</Button>
            </div>
          </form>

          <div className="mt-6 border-t border-border pt-6">
            <h3 className="text-body font-semibold">{S.people.joinLink}</h3>
            <p className="hint mt-1">{S.people.joinLinkHint}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <code className="inline-flex min-h-12 items-center rounded-card border border-border bg-bg px-4 text-body tracking-widest">{studio.join_code}</code>
              <Button size="sm" variant="secondary" onClick={copyCode}>{copied ? S.people.copied : S.people.copyCode}</Button>
            </div>
          </div>
        </section>
      )}

      {/* Pending invites: only when there are some. */}
      {isAdmin && invites.length > 0 && (
        <section className="mt-6" aria-labelledby="pending-heading">
          <h2 id="pending-heading" className="text-body font-semibold">{S.people.pendingInvites}</h2>
          <ul className="card mt-2 divide-y divide-border overflow-hidden">
            {invites.map((inv) => (
              <li key={inv.id} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 text-body max-md:min-h-16">
                <span className="min-w-0 truncate">{inv.email} · {inv.role === "admin" ? S.people.admin : S.people.member}</span>
                <Button size="sm" variant="ghost" onClick={() => revoke(inv.id)} disabled={busy}>{S.people.revoke}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isAdmin && <div className="mt-6"><JoinRequestsCard /></div>}

      {/* Members: one hairline panel. */}
      <section className="mt-6" aria-labelledby="members-heading">
        <h2 id="members-heading" className="text-body font-semibold">{S.people.membersHeading}</h2>
        {people.length === 0 ? (
          <div className="card mt-2 flex flex-col items-center gap-4 px-6 py-10 text-center">
            <Illustration className="text-secondary" />
            <p className="text-body text-secondary">{S.people.empty}</p>
            {isAdmin && <Button variant="secondary" size="sm" onClick={() => setInviteOpen(true)}>{S.people.invite}</Button>}
          </div>
        ) : (
          <ul className="card mt-2 divide-y divide-border overflow-hidden">
            {people.map((p) => {
              const teamNames = teams.filter((t) => p.teamIds.includes(t.id)).map((t) => t.name).join(", ");
              const isMe = p.id === me.userId;
              return (
                <li key={p.id} className="flex min-h-16 items-center gap-4 px-4 py-4">
                  <Avatar name={p.name} color={p.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body font-medium">
                      {p.name}
                      {isMe && <span className="ml-2 text-caption font-normal text-secondary">{S.people.you}</span>}
                    </div>
                    <div className="hint truncate">{p.email} · {p.role === "member" ? S.people.member : S.people.admin} · {teamNames || S.people.noTeams}</div>
                  </div>
                  <span className={cn("shrink-0 text-caption", p.active ? "text-free-fg" : "text-secondary")}>{p.active ? S.people.active : S.people.inactive}</span>
                  {isAdmin && !isMe && p.role !== "owner" && (
                    <Button size="sm" variant="ghost" onClick={() => setActive(p.id, !p.active)} disabled={busy}>
                      {p.active ? S.people.deactivate : S.people.reactivate}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
