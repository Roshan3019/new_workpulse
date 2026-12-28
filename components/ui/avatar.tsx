import { cn } from "@/lib/cn";

export function Avatar({ name, color, size = 32, className }: { name: string; color: string; size?: number; className?: string }) {
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("inline-flex items-center justify-center rounded-full text-white font-medium shrink-0", className)}
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}
      title={name}
    >
      {initials}
    </span>
  );
}
export function AvatarStack({ people, max = 3, size = 28 }: { people: { id: string; name: string; color: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="inline-flex items-center">
      {shown.map((p, i) => (
        <span key={p.id} style={{ marginLeft: i === 0 ? 0 : -8 }} className="rounded-full ring-2 ring-surface">
          <Avatar name={p.name} color={p.color} size={size} />
        </span>
      ))}
      {rest > 0 && (
        <span style={{ marginLeft: -8 }} className="inline-flex items-center justify-center rounded-full bg-bg border border-border text-secondary text-[13px] font-medium ring-2 ring-surface" title={`${rest} more`}>
          <span style={{ width: size, height: size, fontSize: size * 0.38 }} className="inline-flex items-center justify-center">+{rest}</span>
        </span>
      )}
    </span>
  );
}
