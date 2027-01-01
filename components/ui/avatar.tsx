import { cn } from "@/lib/cn";

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or ink, whichever has the higher contrast on the background (WCAG 1.4.3). */
export function initialsColor(background: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return "#FFFFFF";
  const l = luminance(background);
  const white = 1.05 / (l + 0.05);
  const ink = (l + 0.05) / (luminance("#16181D") + 0.05);
  return white >= ink ? "#FFFFFF" : "#16181D";
}

export function Avatar({ name, color, size = 32, className }: { name: string; color: string; size?: number; className?: string }) {
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("inline-flex items-center justify-center rounded-full font-medium shrink-0", className)}
      // Only two type sizes are allowed for initials: caption (13px) for small avatars, body (16px) from 36px up.
      style={{ width: size, height: size, background: color, color: initialsColor(color), fontSize: size >= 36 ? 16 : 13 }}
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
          <span style={{ width: size, height: size, fontSize: size >= 36 ? 16 : 13 }} className="inline-flex items-center justify-center">+{rest}</span>
        </span>
      )}
    </span>
  );
}
