/** One simple isometric line illustration, used on login and empty states only. Decorative. */
export function Illustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" width="160" height="120" className={className} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
      {/* board */}
      <path d="M80 22 L128 46 L80 70 L32 46 Z" />
      <path d="M32 46 L32 74 L80 98 L80 70" />
      <path d="M128 46 L128 74 L80 98" />
      {/* day columns */}
      <path d="M52 58 L52 80 L66 87 L66 65" />
      <path d="M70 52 L70 74 L84 81 L84 59" />
      <path d="M90 46 L90 68 L104 75 L104 53" />
      {/* a pin and a check */}
      <path d="M112 22 L112 34" />
      <circle cx="112" cy="18" r="4" />
      <path d="M40 24 L46 30 L56 18" />
    </svg>
  );
}
