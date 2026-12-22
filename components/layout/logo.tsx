"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/** Monoline "ye" mark. The three strokes draw themselves in (see .logo-draw). */
export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 44 36" fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("logo-draw", className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="44" y2="36" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "color-mix(in srgb, var(--brand) 78%, white)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--brand)" }} />
          <stop offset="1" style={{ stopColor: "color-mix(in srgb, var(--brand) 70%, black)" }} />
        </linearGradient>
      </defs>
      <path pathLength={1} stroke={`url(#${id})`} d="M4 9 L11.5 24" />
      <path pathLength={1} stroke={`url(#${id})`} d="M19 9 L9 32" />
      <path pathLength={1} stroke={`url(#${id})`} d="M25 17 H40 C40 12 37 9 32.5 9 C28 9 25 12.5 25 17 C25 22 28.5 25 33 25 C36 25 38 24 39.5 22.5" />
    </svg>
  );
}
