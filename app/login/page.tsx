"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/illustration";
import { S } from "@/lib/strings";
import { useWorkspaceContext } from "@/lib/data/workspace-context";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z"/>
    </svg>
  );
}

const INPUT = "h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 max-md:min-h-12";

export default function LoginPage() {
  const { supabase, refresh } = useWorkspaceContext();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function google() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/login` },
    });
    if (err) {
      setError(/not enabled|unsupported provider/i.test(err.message) ? S.auth.googleNotEnabled : err.message);
      setBusy(false);
    }
    // On success the browser leaves for Google and comes back signed in.
  }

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
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-6 flex items-center gap-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-card bg-primary text-white font-semibold">D</span>
          <span className="font-semibold">{S.appName}</span>
        </div>
        <Illustration className="mb-4 text-primary" />
        <h1 className="text-title tracking-tight">{mode === "signin" ? S.auth.title : S.auth.signUpTitle}</h1>
        <Button type="button" variant="secondary" className="mt-6 w-full" onClick={google} disabled={busy}>
          <GoogleMark /> {S.auth.google}
        </Button>
        <div className="my-4 flex items-center gap-4 text-caption text-secondary" aria-hidden>
          <span className="h-px flex-1 bg-border" />{S.auth.or}<span className="h-px flex-1 bg-border" />
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && (
            <input className={INPUT} placeholder={S.auth.name} aria-label={S.auth.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          )}
          <input type="email" className={INPUT} placeholder={S.auth.email} aria-label={S.auth.email} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input type="password" minLength={6} className={INPUT} placeholder={S.auth.password} aria-label={S.auth.password} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          {error && <p role="alert" className="text-body text-overdue-fg">{error}</p>}
          {notice && <p role="status" className="text-body text-free-fg">{notice}</p>}
          <Button type="submit" className="w-full" loading={busy}>{busy ? S.auth.working : mode === "signin" ? S.auth.signIn : S.auth.signUp}</Button>
        </form>
        <button type="button" className="mt-4 min-h-10 w-full rounded-card text-center text-body text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-md:min-h-12" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setNotice(null); }}>
          {mode === "signin" ? S.auth.switchToSignUp : S.auth.switchToSignIn}
        </button>
      </div>
    </main>
  );
}
