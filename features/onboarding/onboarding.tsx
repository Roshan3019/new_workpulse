"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspaceContext } from "@/lib/data/workspace-context";

interface PendingInvite { id: string; role: string; studioName: string }

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomJoinCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function Onboarding({ session }: { session: Session }) {
  const { supabase, refresh, signOut } = useWorkspaceContext();
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [studioName, setStudioName] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const { data, error: err } = await supabase.from("invites").select("id, role").eq("status", "pending");
      if (err || !data) return;
      const withNames = await Promise.all(
        data.map(async (inv: { id: string; role: string }) => {
          const { data: preview } = await supabase.rpc("invite_preview", { p_invite_id: inv.id });
          const row = Array.isArray(preview) ? preview[0] : preview;
          return { id: inv.id, role: inv.role, studioName: row?.studio_name ?? "" } as PendingInvite;
        })
      );
      setInvites(withNames.filter((i) => i.studioName));
    })();
  }, [supabase]);

  async function run(action: () => Promise<void>, failMessage?: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(failMessage ?? (err instanceof Error ? err.message : "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  async function createStudio(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !studioName.trim()) return;
    await run(async () => {
      // Generate the id client-side: the studio row cannot be read back until the owner membership exists.
      const studioId = crypto.randomUUID();
      const { error: studioErr } = await supabase.from("studios").insert({
        id: studioId,
        name: studioName.trim(),
        created_by: session.user.id,
        join_code: randomJoinCode(),
      });
      if (studioErr) throw studioErr;
      const { error: memberErr } = await supabase.from("memberships").insert({
        studio_id: studioId,
        user_id: session.user.id,
        role: "owner",
        status: "active",
      });
      if (memberErr) throw memberErr;
      await refresh();
    });
  }

  async function startDemo() {
    if (!supabase) return;
    await run(async () => {
      const { error: err } = await supabase.rpc("create_demo_studio");
      if (err) throw err;
      await refresh();
    });
  }

  async function acceptInvite(id: string) {
    if (!supabase) return;
    await run(async () => {
      const { error: err } = await supabase.rpc("accept_invite", { p_invite_id: id });
      if (err) throw err;
      await refresh();
    });
  }

  async function joinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !code.trim()) return;
    await run(async () => {
      const { error: err } = await supabase.rpc("join_studio_by_code", {
        p_code: code.trim(),
        p_message: message.trim() || null,
      });
      if (err) throw err;
      setRequested(true);
    }, S.onboarding.invalidCode);
  }

  if (requested) {
    return (
      <Shell email={session.user.email ?? ""} onSignOut={signOut}>
        <h2 className="font-semibold">{S.onboarding.waitingTitle}</h2>
        <p className="hint mt-1">{S.onboarding.waitingBody}</p>
        <Button className="mt-4" variant="secondary" onClick={() => run(refresh)} disabled={busy}>{S.onboarding.checkAgain}</Button>
      </Shell>
    );
  }

  return (
    <Shell email={session.user.email ?? ""} onSignOut={signOut}>
      <p className="hint">{S.onboarding.intro}</p>
      {error && <p role="alert" className="mt-4 text-body text-overdue-fg">{error}</p>}

      {invites.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">{S.onboarding.invitesTitle}</h2>
          <ul className="mt-4 space-y-2">
            {invites.map((inv) => (
              <li key={inv.id} className="card flex min-h-16 items-center justify-between gap-4 px-4 py-4">
                <span className="text-body font-medium">{S.onboarding.invitedAs(inv.studioName, inv.role)}</span>
                <Button size="sm" onClick={() => acceptInvite(inv.id)} disabled={busy}>{S.onboarding.accept}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-card bg-bg p-4">
        <h2 className="font-semibold">{S.onboarding.demoTitle}</h2>
        <p className="hint mt-1">{S.onboarding.demoBody}</p>
        <Button className="mt-4" variant="secondary" onClick={startDemo} disabled={busy}>
          {busy ? S.onboarding.demoWorking : S.onboarding.demoButton}
        </Button>
      </section>

      <section className="mt-6">
        <h2 className="font-semibold">{S.onboarding.createTitle}</h2>
        <form onSubmit={createStudio} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            className="h-control flex-1 rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12"
            placeholder={S.onboarding.studioName}
            aria-label={S.onboarding.studioName}
            value={studioName}
            onChange={(e) => setStudioName(e.target.value)}
            required
          />
          <Button type="submit" disabled={busy}>{S.onboarding.createButton}</Button>
        </form>
      </section>

      <section className="mt-6">
        <h2 className="font-semibold">{S.onboarding.joinTitle}</h2>
        <form onSubmit={joinByCode} className="mt-4 space-y-4">
          <input
            className="h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12"
            placeholder={S.onboarding.joinCode}
            aria-label={S.onboarding.joinCode}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <input
            className="h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12"
            placeholder={S.onboarding.joinMessage}
            aria-label={S.onboarding.joinMessage}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={busy}>{S.onboarding.joinButton}</Button>
        </form>
      </section>
    </Shell>
  );
}

function Shell({ email, onSignOut, children }: { email: string; onSignOut: () => Promise<void>; children: React.ReactNode }) {
  return (
    <main className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-lg card p-6">
        <h1 className="text-title tracking-tight">{S.onboarding.title}</h1>
        <div className="mt-4">{children}</div>
        <div className="mt-8 flex items-center justify-between border-t border-border pt-4 text-caption text-secondary">
          <span>{S.onboarding.signedInAs(email)}</span>
          <button className="min-h-10 underline max-md:min-h-12" onClick={() => onSignOut()}>{S.auth.signOut}</button>
        </div>
      </div>
    </main>
  );
}
