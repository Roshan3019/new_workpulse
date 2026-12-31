import { cn } from "@/lib/cn";
import type { TaskStatus } from "@/lib/types";

const styles: Record<string, string> = {
  pending: "bg-bg text-secondary border border-border",
  in_progress: "bg-primary-soft text-primary-hover",
  in_review: "bg-warn-bg text-warn-fg",
  done: "bg-free-bg text-free-fg",
  overdue: "bg-overdue-bg text-overdue-fg",
  free: "bg-free-bg text-free-fg",
  neutral: "bg-bg text-secondary border border-border",
};
export function Badge({ status, label, className }: { status: string; label: string; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium", styles[status] ?? styles.neutral, className)}>{label}</span>;
}
export function statusLabel(status: TaskStatus | "overdue"): string {
  return status === "in_progress" ? "In progress" : status === "in_review" ? "In review" : status === "done" ? "Done" : status === "overdue" ? "Overdue" : "Pending";
}
