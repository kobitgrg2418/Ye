"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** Round checkbox. The tick draws itself (pathLength) when completed. */
export function CheckCircle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cn("grid size-6 shrink-0 place-items-center rounded-full border transition-colors", checked ? "border-ink bg-ink" : "border-fg/30 hover:border-fg/60")}
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="var(--accent)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
        <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ duration: 0.2 }} />
      </svg>
    </button>
  );
}
