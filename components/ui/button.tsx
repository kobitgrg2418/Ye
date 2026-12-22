"use client";

import { forwardRef, useState } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "btn-shine bg-accent text-accent-ink hover:shadow-[0_8px_20px_-8px_var(--brand)]",
  accent: "btn-shine bg-accent text-accent-ink hover:brightness-110",
  soft: "bg-muted text-fg hover:bg-muted/70",
  ghost: "bg-transparent text-fg-muted hover:bg-muted/70 hover:text-fg",
  danger: "bg-bad-bg text-bad-fg hover:brightness-95",
} as const;

const sizes = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-[15px]",
  lg: "h-12 px-6 text-[15px]",
  icon: "h-10 w-10 p-0",
} as const;

export function buttonClass(variant: keyof typeof variants = "primary", size: keyof typeof sizes = "md", className?: string) {
  return cn(
    "inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-pill font-medium transition-[color,background-color,box-shadow,filter] duration-200 btn-fx",
    "disabled:pointer-events-none disabled:opacity-45",
    variants[variant],
    sizes[size],
    className,
  );
}

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  children?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, disabled, className, children, type = "button", onPointerDown, ...props },
  ref,
) {
  const [ripple, setRipple] = useState<{ id: number; x: number; y: number; d: number } | null>(null);
  return (
    <motion.button
      ref={ref}
      type={type}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 24 }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const d = Math.max(r.width, r.height) * 2;
        setRipple((p) => ({ id: (p?.id ?? 0) + 1, x: e.clientX - r.left - d / 2, y: e.clientY - r.top - d / 2, d }));
        onPointerDown?.(e);
      }}
      disabled={disabled || loading}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
      {ripple && <span key={ripple.id} aria-hidden className="btn-ripple" style={{ left: ripple.x, top: ripple.y, width: ripple.d, height: ripple.d }} />}
    </motion.button>
  );
});
