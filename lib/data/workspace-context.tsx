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
  /** Increments whenever realtime reports a change in the studio. Panels use it to reload their own detail. */
  revision: number;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

/** Tables whose changes are streamed to the open studio (all have studio_id; see migration phase2_realtime_demo). */
const REALTIME_TABLES = [
  "memberships",
  "teams",
  "clients",
  "holidays",
  "tasks",
  "work_blocks",
  "unavailability",
  "join_requests",
  "task_comments",
  "task_links",
  "task_activity",
  "notifications",
] as const;

const DEBOUNCE_MS = 250;

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const supabase = useMemo(() => (hasSupabaseConfig ? createBrowserClient() : null), []);
  const studioId = state.status === "ready" ? state.data.studioId : null;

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
    supabase.auth.getSession().then(({ data }) => {
      if (active) void resolve(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Token refreshes do not change who is signed in; only re-resolve on real changes.
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        supabase.auth.getSession().then(({ data }) => {
          if (active) void resolve(data.session);
        });
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, resolve]);

  // Live updates: any change to this studio's rows triggers a quiet reload.
  // A failed background reload keeps the current screen instead of blanking the app.
  useEffect(() => {
    if (!supabase || !studioId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const reloadQuietly = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session || !active) return;
      try {
        const result = await loadWorkspace(supabase, data.session.user.id);
        if (!active || result.kind !== "ready") return;
        setState((prev) =>
          prev.status === "ready" ? { status: "ready", session: prev.session, data: result.data } : prev
        );
        setRevision((r) => r + 1);
      } catch {
        // Keep showing the last good data; the next change will try again.
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void reloadQuietly();
      }, DEBOUNCE_MS);
    };

    const channel = supabase.channel(`studio:${studioId}`);
    for (const table of REALTIME_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `studio_id=eq.${studioId}` },
        schedule
      );
    }
    channel.subscribe();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, studioId]);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    await resolve(data.session);
  }, [supabase, resolve]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setState({ status: "signed_out" });
  }, [supabase]);

  const value = useMemo(
    () => ({ state, supabase, revision, refresh, signOut }),
    [state, supabase, revision, refresh, signOut]
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspaceContext must be used inside WorkspaceProvider");
  return ctx;
}

/** Returns loaded workspace data. Only call inside a page that the gate renders after state is "ready". */
export function useWorkspace(): WorkspaceData & {
  refresh: () => Promise<void>;
  supabase: SupabaseClient;
  revision: number;
} {
  const { state, refresh, supabase, revision } = useWorkspaceContext();
  if (state.status !== "ready" || !supabase) throw new Error("Workspace is not ready yet.");
  return { ...state.data, refresh, supabase, revision };
}
