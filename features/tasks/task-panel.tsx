"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Paperclip, MessageSquare, Clock3, History, PencilLine } from "lucide-react";
import type { Task, TaskStatus } from "@/lib/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { addTaskComment, addTaskLink, loadTaskDetail, setTaskStatus, type TaskDetailData } from "@/lib/data/mutations";
import { Badge, statusLabel } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { formatTime } from "@/lib/time";
import { isOverdue, memberCanMove } from "@/lib/rules";
import { cn } from "@/lib/cn";
import { ScheduleEditor } from "@/features/tasks/schedule-editor";

const tabs = [
  { id: "notes", label: S.taskPanel.notes, icon: PencilLine },
  { id: "schedule", label: S.taskPanel.schedule, icon: Clock3 },
  { id: "comments", label: S.taskPanel.comments, icon: MessageSquare },
  { id: "links", label: S.taskPanel.links, icon: Paperclip },
  { id: "history", label: S.taskPanel.history, icon: History },
] as const;

export function TaskPanel({ task: opened, onClose }: { task: Task; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("notes");
  // Status change in flight, shown straight away so the highlight moves with the click.
  const [pendingStatus, setPendingStatus] = useState<TaskStatus | null>(null);
  const [comment, setComment] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<TaskDetailData>({ comments: [], links: [], activity: [] });
  const ws = useWorkspace();
  const { people, clients, me, revision, supabase, isAdmin, tasks } = ws;
  // The workspace copy is the live one; the panel was opened with a snapshot that goes stale after a save.
  const task = tasks.find((t) => t.id === opened.id) ?? opened;
  const shownStatus: TaskStatus = pendingStatus ?? task.status;
  const shownTask: Task = { ...task, status: shownStatus };
  const statusOptions: TaskStatus[] = ["pending", "in_progress", "in_review", "done"];
  const canSetStatus = isAdmin || task.assigneeIds.includes(me.userId) || task.createdBy === me.userId;
  const myName = people.find((p) => p.id === me.userId)?.name ?? "";
  const ctx = { supabase, studioId: ws.studioId, userId: me.userId };

  async function reloadDetail() {
    setDetail(await loadTaskDetail(supabase, task.id));
  }
  useEffect(() => {
    let active = true;
    loadTaskDetail(supabase, task.id)
      .then((d) => active && setDetail(d))
      .catch((err) => active && setError(err instanceof Error ? err.message : "Could not load this task."));
    return () => { active = false; };
    // Reload when the task id changes or realtime reports a studio change.
  }, [supabase, task.id, revision]);

  async function sendComment() {
    if (!comment.trim()) return;
    setError(null);
    try {
      await addTaskComment(ctx, task.id, comment);
      setComment("");
      await reloadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the comment.");
    }
  }

  async function changeStatus(status: TaskStatus) {
    if (status === shownStatus) return;
    setError(null);
    setPendingStatus(status);
    try {
      await setTaskStatus(ctx, task, status, myName, S.status[status]);
      await ws.refresh();
      await reloadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the status.");
    } finally {
      setPendingStatus(null);
    }
  }

  async function sendLink() {
    if (!linkLabel.trim() || !/^https?:\/\//.test(linkUrl.trim())) {
      setError("Add a label and a link that starts with https://");
      return;
    }
    setError(null);
    try {
      await addTaskLink(ctx, task.id, linkLabel, linkUrl);
      setLinkLabel("");
      setLinkUrl("");
      setLinkOpen(false);
      await reloadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the link.");
    }
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  const clientObj = clients.find((c) => c.id === task.clientId);
  const assignees = people.filter((p) => task.assigneeIds.includes(p.id));
  const overdue = isOverdue(shownTask);

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={task.title}>
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside className="glass glass-text absolute inset-x-0 bottom-0 top-16 flex flex-col rounded-t-panel border-t border-border md:inset-y-0 md:left-auto md:right-0 md:w-[464px] md:rounded-none md:border-l md:border-t-0">
        <header className="flex items-start justify-between gap-4 border-b border-border px-4 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {clientObj && <span className="h-6 w-1 shrink-0 rounded-card" style={{ background: clientObj.color }} aria-hidden />}
              <h2 className="truncate text-heading">{task.title}</h2>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge status={overdue ? "overdue" : shownStatus} label={statusLabel(overdue ? "overdue" : shownStatus)} />
              {task.priority === "urgent" && <Badge status="in_review" label={S.assign.urgent} />}
              {task.needsReview && <Badge status="neutral" label={S.assign.needsReviewLabel} />}
            </div>
          </div>
          <button onClick={onClose} className="touch-target inline-flex items-center justify-center rounded-card text-secondary hover:bg-bg" aria-label={S.taskPanel.close}><X size={20} aria-hidden="true" /></button>
        </header>

        {canSetStatus && (
          <div className="px-4 pt-4">
            <div className="label mb-2">{S.flows.setStatus}</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={S.flows.setStatus}>
              {statusOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={shownStatus === st}
                  disabled={!isAdmin && !memberCanMove(task.status, st, task.needsReview)}
                  onClick={() => changeStatus(st)}
                  className={cn("h-control px-4 rounded-card border text-body disabled:cursor-not-allowed disabled:opacity-40 max-md:min-h-12", shownStatus === st ? "border-primary bg-primary-soft text-primary" : "border-border text-secondary hover:bg-bg")}
                >
                  {S.status[st]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-border px-4 pt-4" role="tablist" aria-label={task.title}>
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("flex h-control items-center gap-2 whitespace-nowrap rounded-card px-4 text-body max-md:min-h-12", tab === t.id ? "bg-primary-soft text-primary" : "text-secondary hover:bg-bg")}>
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          {tab === "notes" && (
            <div className="space-y-4">
              <p className="text-body whitespace-pre-wrap">{task.notes || <span className="text-secondary">No notes yet.</span>}</p>
              <div className="flex items-center gap-4">
                <span className="hint">{S.tasks.due}:</span>
                <span className="text-body">{task.dueAt ? formatTime(task.dueAt) : S.tasks.notScheduled}</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="hint">{S.tasks.person}:</span>
                <span className="flex gap-2">{assignees.map((a) => <Avatar key={a.id} name={a.name} color={a.color} size={24} />)}</span>
                <span className="text-body">{assignees.map((a) => a.name).join(", ") || "Unassigned"}</span>
              </div>
            </div>
          )}
          {tab === "schedule" && <ScheduleEditor task={task} />}
          {error && <p role="alert" className="mb-4 text-body text-overdue-fg">{error}</p>}
          {tab === "comments" && (
            <div className="space-y-4">
              {detail.comments.map((c) => {
                const author = people.find((p) => p.id === c.authorId);
                return (
                  <div key={c.id} className="flex gap-4">
                    {author && <Avatar name={author.name} color={author.color} size={28} />}
                    <div className="card px-4 py-2">
                      <div className="text-caption font-medium">{author?.name}</div>
                      <div className="text-body">{c.body}</div>
                    </div>
                  </div>
                );
              })}
              <div className="flex gap-2">
                <input className="h-control flex-1 rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" placeholder={S.taskPanel.addComment} value={comment} onChange={(e) => setComment(e.target.value)} />
                <Button size="sm" disabled={!comment.trim()} onClick={sendComment}>{S.taskPanel.send}</Button>
              </div>
            </div>
          )}
          {tab === "links" && (
            <ul className="space-y-4">
              {detail.links.map((l) => (
                <li key={l.id}><a href={l.url} target="_blank" rel="noreferrer" className="card flex min-h-12 items-center gap-4 px-4 py-2 text-body text-primary hover:underline"><Paperclip size={16} aria-hidden="true" /> {l.label}</a></li>
              ))}
              {linkOpen ? (
                <li className="space-y-2">
                  <input className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" placeholder={S.taskPanel.linkLabel} aria-label={S.taskPanel.linkLabel} value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} />
                  <input className="h-control w-full rounded-card border border-border bg-surface px-4 text-body max-md:min-h-12" placeholder={S.taskPanel.linkUrl} aria-label={S.taskPanel.linkUrl} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={sendLink}>{S.taskPanel.addLink}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setLinkOpen(false)}>{S.common.cancel}</Button>
                  </div>
                </li>
              ) : (
                <li><Button variant="secondary" size="sm" onClick={() => setLinkOpen(true)}>{S.taskPanel.addLink}</Button></li>
              )}
            </ul>
          )}
          {tab === "history" && (
            <ul className="space-y-4">
              {detail.activity.map((a) => (
                <li key={a.id} className="flex items-start gap-4 text-body"><History size={16} className="mt-1 shrink-0 text-secondary" aria-hidden="true" /> <span>{a.text}</span></li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
