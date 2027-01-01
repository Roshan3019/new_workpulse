"use client";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspaceContext } from "@/lib/data/workspace-context";
import { loadNotifications, markNotificationsRead, type AppNotification } from "@/lib/data/notifications";

/** In-app notifications: a bell with an unread count and the latest items. Live through realtime. */
export function NotificationsBell({ placement = "up" }: { placement?: "up" | "down" }) {
  const { supabase, revision, state } = useWorkspaceContext();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = state.status === "ready";

  useEffect(() => {
    if (!supabase || !ready) return;
    let active = true;
    loadNotifications(supabase)
      .then((rows) => active && setItems(rows))
      .catch((err) => active && setError(err instanceof Error ? err.message : S.notify.loadFailed));
    return () => { active = false; };
  }, [supabase, ready, revision]);

  const unread = items.filter((n) => !n.readAt).length;

  async function markAllRead() {
    if (!supabase) return;
    setError(null);
    try {
      await markNotificationsRead(supabase, items.filter((n) => !n.readAt).map((n) => n.id));
      setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })));
    } catch (err) {
      setError(err instanceof Error ? err.message : S.notify.loadFailed);
    }
  }

  if (!ready) return null;

  return (
    <div className="relative h-control w-control max-md:min-h-12 max-md:w-12">
      <Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label={S.notify.bellLabel(unread)} className="relative">
        <Bell size={20} strokeWidth={1.8} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[11px] leading-[18px] text-center tabular-nums" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>
      {open && (
        <div role="dialog" aria-label={S.notify.title} className={placement === "up" ? "absolute left-0 bottom-full mb-2 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-panel border glass glass-text p-3" : "absolute right-0 top-full mt-2 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-panel border glass glass-text p-3"}>
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <h2 className="text-body font-semibold">{S.notify.title}</h2>
            {unread > 0 && <button type="button" className="text-caption text-primary underline underline-offset-2" onClick={markAllRead}>{S.notify.markAllRead}</button>}
          </div>
          {error && <p role="alert" className="px-1 pb-2 text-caption text-overdue-fg">{error}</p>}
          {items.length === 0 ? (
            <p className="hint px-1 py-2">{S.notify.empty}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-border">
              {items.map((n) => (
                <li key={n.id} className={n.readAt ? "px-1 py-2" : "px-1 py-2 bg-primary-soft/50"}>
                  <div className="text-body">{n.title}</div>
                  <div className="hint tabular-nums">{new Date(n.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
