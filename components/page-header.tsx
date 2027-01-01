import { cn } from "@/lib/cn";

export function PageHeader({ title, children, className }: { title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-4", className)}>
      <h1 className="text-title tracking-tight">{title}</h1>
      {children}
    </div>
  );
}
