"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { SupabaseClient, Session } from "@supabase/supabase-js";
import { createBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { loadWorkspace, type WorkspaceData } from "./load";

type State =
  | { status: "loading" }
  | { status: "config_missing" }
  | { status: "signed_out" }
  | { status: "needs_onboarding"; session: Session }
  | { status: "ready"; session: Session; data: WorkspaceData }
  | { status: "error"; message: string };

interface WorkspaceContextValue {
  state: State;
  supabase: SupabaseClient | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const supabase = useMemo(() => (hasSupabaseConfig ? createBrowserClient() : null), []);

  const resolve = useCallback(
    async (session: Session | null) => {
      if (!supabase) return setState({ status: "config_missing" });
      if (!session) return setState({ status: "signed_out" });
      try {
        const result = await loadWorkspace(supabase, session.user.id);
        if (result.kind === "needs_onboarding") setState({ status: "needs_onboarding", session });
        else setState({ status: "ready", session, data: result.data });
      } catch (err) {
        setState({ status: "error", message: err instanceof Error ? err.message : "Something went wrong." });
      }
    },
    [supabase]
  );

  useEffect(() => {
    if (!supabase) return setState({ status: "config_missing" });
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) void resolve(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Token refreshes do not change who is signed in; only re-resolve on real changes.
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        supabase.auth.getSession().then(({ data }) => { if (active) void resolve(data.session); });
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, resolve]);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    await resolve(data.session);
  }, [supabase, resolve]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setState({ status: "signed_out" });
  }, [supabase]);

  const value = useMemo(() => ({ state, supabase, refresh, signOut }), [state, supabase, refresh, signOut]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspaceContext must be used inside WorkspaceProvider");
  return ctx;
}

/** Returns loaded workspace data. Only call inside a page that the gate renders after state is "ready". */
export function useWorkspace(): WorkspaceData & { refresh: () => Promise<void>; supabase: SupabaseClient } {
  const { state, refresh, supabase } = useWorkspaceContext();
  if (state.status !== "ready" || !supabase) throw new Error("Workspace is not ready yet.");
  return { ...state.data, refresh, supabase };
}
