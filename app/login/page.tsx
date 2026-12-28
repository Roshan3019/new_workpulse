"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspaceContext } from "@/lib/data/workspace-context";

export default function LoginPage() {
  const { supabase, refresh } = useWorkspaceContext();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() || email.split("@")[0] } },
        });
        if (err) throw err;
        if (!data.session) setNotice(S.auth.confirmSent);
        else await refresh();
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        await refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : S.auth.errorTitle);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-card bg-primary text-white font-semibold">D</span>
          <span className="font-semibold">{S.appName}</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">{mode === "signin" ? S.auth.title : S.auth.signUpTitle}</h1>
        <form onSubmit={submit} className="mt-5 space-y-3">
          {mode === "signup" && (
            <input className="h-11 w-full rounded-card border border-border px-3 text-sm" placeholder={S.auth.name} aria-label={S.auth.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          )}
          <input type="email" className="h-11 w-full rounded-card border border-border px-3 text-sm" placeholder={S.auth.email} aria-label={S.auth.email} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input type="password" minLength={6} className="h-11 w-full rounded-card border border-border px-3 text-sm" placeholder={S.auth.password} aria-label={S.auth.password} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          {error && <p role="alert" className="text-sm text-overdue-fg">{error}</p>}
          {notice && <p role="status" className="text-sm text-free-fg">{notice}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? S.auth.working : mode === "signin" ? S.auth.signIn : S.auth.signUp}</Button>
        </form>
        <button className="mt-4 w-full text-center text-sm text-primary hover:underline" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setNotice(null); }}>
          {mode === "signin" ? S.auth.switchToSignUp : S.auth.switchToSignIn}
        </button>
      </div>
    </main>
  );
}
