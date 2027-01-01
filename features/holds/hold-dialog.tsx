"use client";
import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "@/components/use-focus-trap";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/data/workspace-context";
import { confirmHold, releaseHold } from "@/lib/data/mutations";
import { S } from "@/lib/strings";
import { fmtWallRange } from "@/lib/time";

export interface HoldTarget {
  holdId: string;
  label: string;
  personName: string;
  startMin: number;
  endMin: number;
}

const inputCls = "h-control w-full rounded-control border border-border bg-surface px-4 text-body text-ink placeholder:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/**
 * Admin-only: confirm a hold as a real booking, or release it. Members never see holds, so this
 * dialog is only opened from admin views. The database checks the admin role again.
 */
export function HoldDialog({ target, onClose }: { target: HoldTarget | null; onClose: () => void }) {
  const ws = useWorkspace();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, !!target);

  useEffect(() => {
    if (target) { setName(target.label); setError(null); }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape" && !saving) onClose(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [target, saving, onClose]);

  if (!target) return null;
  const current = target;
  const context = { supabase: ws.supabase, studioId: ws.studioId, userId: ws.me.userId };

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setError(null);
    try {
      await action();
      await ws.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : S.holds.gone);
    } finally {
      setSaving(false);
    }
  }

  const time = fmtWallRange(current.startMin, current.endMin);

  return createPortal(
    <div ref={dialogRef} className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={S.holds.dialogTitle}>
      <div className="absolute inset-0 bg-black/30" onClick={() => !saving && onClose()} />
      <div className="relative w-full max-w-md rounded-t-panel border border-border bg-surface p-6 shadow-layer sm:rounded-panel">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <div className="text-caption text-secondary">{S.holds.dialogTitle}</div>
            <div className="font-heading text-heading text-ink">{current.personName}</div>
            <div className="text-caption tabular-nums text-secondary">{time}</div>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            className="touch-target inline-flex items-center justify-center rounded-card text-secondary hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={S.taskPanel.close}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <label className="block">
          <span className="mb-2 block text-caption font-medium text-secondary">{S.holds.confirmName}</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} disabled={saving} />
        </label>
        <p className="mt-2 text-caption text-secondary">{S.holds.confirmHelp}</p>

        {error && <p role="alert" className="mt-4 rounded-card bg-overdue-bg px-4 py-2 text-caption text-overdue-fg">{error}</p>}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variant="secondary" onClick={() => run(() => releaseHold(context, current.holdId))} disabled={saving}>
            {S.holds.release}
          </Button>
          <Button
            onClick={() => {
              if (!name.trim()) { setError(S.holds.noName); return; }
              void run(() => confirmHold(context, current.holdId, name));
            }}
            loading={saving}
            disabled={saving}
          >
            {saving ? S.holds.saving : S.holds.confirm}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
