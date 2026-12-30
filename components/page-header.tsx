import { cn } from "@/lib/cn";

export function PageHeader({ title, children, className }: { title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <h1 className="text-2xl tracking-tight">{title}</h1>
      {children}
    </div>
  );
}
