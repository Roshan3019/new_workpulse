import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssignState } from "@/features/assign/assign-store";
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
  if (!clientId && input.newClientName.trim()) {
    const { data, error } = await supabase
      .from("clients")
      .insert({ studio_id: studioId, name: input.newClientName.trim() })
      .select("id")
      .single();
    if (error) throw error;
    clientId = data.id as string;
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
