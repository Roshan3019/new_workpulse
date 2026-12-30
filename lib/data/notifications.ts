import type { SupabaseClient } from "@supabase/supabase-js";

export type NotificationKind = "assigned" | "review_requested" | "done" | "comment" | "leave_filed" | "leave_decided";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  taskId: string | null;
  unavailabilityId: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationRow {
  id: string;
  kind: NotificationKind;
  title: string;
  task_id: string | null;
  unavailability_id: string | null;
  read_at: string | null;
  created_at: string;
}

/** The signed-in user's latest notifications (RLS limits rows to the recipient). */
export async function loadNotifications(supabase: SupabaseClient, limit = 30): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, task_id, unavailability_id, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as NotificationRow[]).map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    taskId: r.task_id,
    unavailabilityId: r.unavailability_id,
    readAt: r.read_at,
    createdAt: r.created_at,
  }));
}

/** Marks the given notifications read. The database only lets the read time change. */
export async function markNotificationsRead(supabase: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .in("id", ids)
    .is("read_at", null);
  if (error) throw error;
}

export interface LeaveClash {
  blockId: string;
  taskId: string;
  taskTitle: string;
  startsAt: string;
  endsAt: string;
}

/** Work already scheduled over a leave request. Admins only; the approval guard stays the final check. */
export async function loadLeaveClashes(supabase: SupabaseClient, unavailabilityId: string): Promise<LeaveClash[]> {
  const { data, error } = await supabase.rpc("leave_clashes", { p_unavailability_id: unavailabilityId });
  if (error) throw error;
  return ((data ?? []) as { block_id: string; task_id: string; task_title: string; starts_at: string; ends_at: string }[]).map((r) => ({
    blockId: r.block_id,
    taskId: r.task_id,
    taskTitle: r.task_title,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
  }));
}
