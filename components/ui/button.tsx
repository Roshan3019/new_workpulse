"use client";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Control heights follow the premium UI grid: 40px, 48px for the large size and on small screens.
 * `sm` is the compact size for dense rows (caption text), `md` the default, `lg` the 48px size.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-card text-body font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-50 disabled:pointer-events-none aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-hover",
        secondary: "bg-surface text-ink border border-border hover:bg-bg",
        ghost: "text-secondary hover:text-ink hover:bg-bg",
        danger: "bg-overdue-bg text-overdue-fg hover:bg-overdue-hover",
      },
      size: {
        // max-md picks 48px on phones; from md up the minimum height is 40px.
        sm: "max-md:min-h-12 max-md:px-4 px-4 text-caption gap-2 md:min-h-control",
        md: "max-md:min-h-12 px-4 md:min-h-control",
        lg: "max-md:min-h-12 px-6 md:min-h-control-lg",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner, keeps the label, and blocks repeat presses while work is in progress. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
      {children}
    </Comp>
  );
});
export { buttonVariants };
