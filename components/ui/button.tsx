"use client";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-card text-sm font-medium transition-colors touch-target disabled:opacity-50 disabled:pointer-events-none",
  {
    variants: {
      variant: { primary: "bg-primary text-white hover:bg-[#274fd6]", secondary: "bg-surface text-ink border border-border hover:bg-bg", ghost: "text-secondary hover:text-ink hover:bg-bg", danger: "bg-overdue-bg text-overdue-fg hover:bg-[#fbd9d5]" },
      size: { sm: "h-9 px-3 text-[13px]", md: "h-11 px-4", lg: "h-12 px-5 text-base" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean; }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant, size, asChild = false, ...props }, ref) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} ref={ref} {...props} />;
});
export { buttonVariants };
