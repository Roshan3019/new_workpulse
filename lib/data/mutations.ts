import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssignState } from "@/features/assign/assign-store";
import type { TaskStatus } from "@/lib/types";
import { wallToISO } from "@/lib/time";
import { mapActivity, mapComments, mapLinks, type TaskActivityRow, type TaskCommentRow, type TaskLinkRow } from "./mapping";

export interface TaskDetailData {
  comments: ReturnType<typeof mapComments>;
  links: ReturnType<typeof mapLinks>;
  activity: ReturnType<typeof mapActivity>;
}

/** Loads comments, links and activity for one task (RLS limits to tasks the user can see). */
export async function loadTaskDetail(supabase: SupabaseClient, taskId: string): Promise<TaskDetailData> {
  const [c, l, a] = await Promise.all([
    supabase.from("task_comments").select("id, task_id, author_id, body, created_at").eq("task_id", taskId).order("created_at"),
    supabase.from("task_links").select("id, task_id, label, url").eq("task_id", taskId).order("created_at"),
    supabase.from("task_activity").select("id, task_id, text, created_at").eq("task_id", taskId).order("created_at"),
  ]);
  for (const r of [c, l, a]) if (r.error) throw r.error;
  return {
    comments: mapComments((c.data ?? []) as TaskCommentRow[]),
    links: mapLinks((l.data ?? []) as TaskLinkRow[]),
    activity: mapActivity((a.data ?? []) as TaskActivityRow[]),
  };
}

export interface CreateTaskContext {
  supabase: SupabaseClient;
  studioId: string;
  userId: string;
}

/** Creates a task from the Assign panel, plus a work block when a person and time are chosen. */
export async function createTaskFromAssign(ctx: CreateTaskContext, input: AssignState): Promise<string> {
  const { supabase, studioId, userId } = ctx;

  let clientId = input.clientId;
  const typedName = input.newClientName.trim();
  if (!clientId && typedName) {
    // Reuse an existing client with the same name (case-insensitive) before creating one.
    const { data: existing, error: findErr } = await supabase
      .from("clients")
      .select("id")
      .eq("studio_id", studioId)
      .ilike("name", typedName.replace(/[\\%_]/g, (m) => "\\" + m))
      .limit(1);
    if (findErr) throw findErr;
    if (existing && existing.length > 0) {
      clientId = existing[0].id as string;
    } else {
      const { data, error } = await supabase
        .from("clients")
        .insert({ studio_id: studioId, name: typedName })
        .select("id")
        .single();
      if (error) throw error;
      clientId = data.id as string;
    }
  }

  const scheduled = !input.scheduleLater && Boolean(input.personId);
  const assignees = scheduled && input.personId ? [input.personId] : [];
  const dueAt = input.dueDate ? new Date(`${input.dueDate}T18:00:00+05:30`).toISOString() : null;

  const { data: task, error: taskErr } = await supabase
    .from("tasks")
    .insert({
      studio_id: studioId,
      title: input.title.trim(),
      client_id: clientId,
      notes: input.notes.trim(),
      status: "pending",
      priority: input.priority,
      needs_review: input.needsReview,
      due_at: dueAt,
      assignee_ids: assignees,
      team_id: input.teamId,
      created_by: userId,
    })
    .select("id")
    .single();
  if (taskErr) throw taskErr;
  const taskId = task.id as string;

  if (scheduled && input.personId) {
    const { error: blockErr } = await supabase.from("work_blocks").insert({
      studio_id: studioId,
      task_id: taskId,
      person_id: input.personId,
      starts_at: wallToISO(input.date, input.start),
      ends_at: wallToISO(input.date, input.end),
    });
    if (blockErr) throw blockErr;
  }

  await supabase.from("task_activity").insert({
    studio_id: studioId,
    task_id: taskId,
    actor_id: userId,
    text: scheduled ? "Task created and scheduled" : "Task created",
  });
  return taskId;
}

export async function addTaskComment(ctx: CreateTaskContext, taskId: string, body: string): Promise<void> {
  const { error } = await ctx.supabase.from("task_comments").insert({
    studio_id: ctx.studioId,
    task_id: taskId,
    author_id: ctx.userId,
    body: body.trim(),
  });
  if (error) throw error;
}

export async function addTaskLink(ctx: CreateTaskContext, taskId: string, label: string, url: string): Promise<void> {
  const { error } = await ctx.supabase.from("task_links").insert({
    studio_id: ctx.studioId,
    task_id: taskId,
    label: label.trim(),
    url: url.trim(),
    created_by: ctx.userId,
  });
  if (error) throw error;
}

/** Moves a task to a new status and records it in the task history. RLS limits this to admins and assignees/creators. */
export async function setTaskStatus(
  ctx: CreateTaskContext,
  task: { id: string },
  status: TaskStatus,
  actorName: string,
  statusLabel: string
): Promise<void> {
  const { error } = await ctx.supabase.from("tasks").update({ status }).eq("id", task.id);
  if (error) throw error;
  const { error: logErr } = await ctx.supabase.from("task_activity").insert({
    studio_id: ctx.studioId,
    task_id: task.id,
    actor_id: ctx.userId,
    text: `${actorName} set status to ${statusLabel}`,
  });
  if (logErr) throw logErr;
}

export interface UnavailabilityInput {
  kind: "leave" | "busy";
  startsAt: string;
  endsAt: string;
  note: string;
}

/** Files leave or busy time for the signed-in person. Members always file it as pending; an admin approves it. */
export async function fileUnavailability(ctx: CreateTaskContext, input: UnavailabilityInput): Promise<void> {
  if (new Date(input.endsAt) <= new Date(input.startsAt)) throw new Error("The end time must be after the start time.");
  const { error } = await ctx.supabase.from("unavailability").insert({
    studio_id: ctx.studioId,
    person_id: ctx.userId,
    kind: input.kind,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    note: input.note.trim() || null,
    approval: "pending",
  });
  if (error) throw error;
}

/** Admin decision on a leave or busy request. */
export async function decideUnavailability(
  supabase: SupabaseClient,
  id: string,
  approval: "approved" | "rejected"
): Promise<void> {
  const { error } = await supabase.from("unavailability").update({ approval }).eq("id", id);
  if (error) throw error;
}

export interface JoinRequestRow {
  id: string;
  user_id: string;
  display_name: string;
  email: string;
  message: string | null;
  created_at: string;
}

/** Admin-only: pending join requests for the studio (names come through an RPC that checks admin rights). */
export async function loadJoinRequests(supabase: SupabaseClient, studioId: string): Promise<JoinRequestRow[]> {
  const { data, error } = await supabase.rpc("list_join_requests", { p_studio_id: studioId });
  if (error) throw error;
  return (data ?? []) as JoinRequestRow[];
}

/** Admin decision on a join request. Approval creates the membership with the chosen role and teams. */
export async function decideJoinRequest(
  supabase: SupabaseClient,
  requestId: string,
  decision: "approve" | "reject",
  role: "member" | "admin",
  teamIds: string[]
): Promise<void> {
  if (decision === "approve") {
    const { error } = await supabase.rpc("approve_join_request", {
      p_request_id: requestId,
      p_role: role,
      p_team_ids: teamIds,
    });
    if (error) throw error;
    return;
  }
  const { data: userData } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("join_requests")
    .update({ status: "rejected", reviewed_by: userData.user?.id ?? null, reviewed_at: new Date().toISOString() })
    .eq("id", requestId);
  if (error) throw error;
}
