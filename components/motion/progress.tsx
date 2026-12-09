"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP, GSAP_EASE } from "@/lib/gsap";
import { cn } from "@/lib/utils";

/** Animated ring. Black track + lime arc, like the sleep ring in the reference. */
export function ProgressRing({
  value,
  size = 120,
  stroke = 14,
  track = "var(--ink)",
  arc = "var(--accent)",
  className,
  title,
  children,
}: {
  title?: string;
  value: number;
  size?: number;
  stroke?: number;
  track?: string;
  arc?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<SVGCircleElement>(null);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value)) / 100;

  useGSAP(
    () => {
      if (!ref.current) return;
      const to = c * (1 - pct);
      if (prefersReducedMotion()) gsap.set(ref.current, { strokeDashoffset: to });
      else gsap.fromTo(ref.current, { strokeDashoffset: c }, { strokeDashoffset: to, duration: 1, ease: GSAP_EASE });
    },
    { dependencies: [pct, c] },
  );

  return (
    <div className={cn("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={title ?? `${Math.round(pct * 100)} percent`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle ref={ref} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={arc} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c} />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/** Horizontal tick ruler with a marker, as on the "Biological age" card. */
export function TickRuler({ value, max = 100, ticks = 40, className, color = "currentColor" }: { value: number; max?: number; ticks?: number; className?: string; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const idx = Math.round((Math.max(0, Math.min(max, value)) / max) * (ticks - 1));

  useGSAP(
    () => {
      const bars = ref.current?.querySelectorAll("[data-tick]");
      if (!bars?.length) return;
      if (prefersReducedMotion()) return;
      gsap.from(bars, { scaleY: 0.2, opacity: 0, transformOrigin: "bottom", duration: 0.5, ease: GSAP_EASE, stagger: { each: 0.012, from: "start" } });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={cn("flex h-8 items-end justify-between gap-[3px]", className)} aria-hidden>
      {Array.from({ length: ticks }, (_, i) => {
        const major = i % 5 === 0;
        const active = i === idx;
        return (
          <span
            key={i}
            data-tick
            className="w-[2px] rounded-full"
            style={{ height: active ? "100%" : major ? "62%" : "38%", background: active ? "var(--accent)" : color, opacity: active ? 1 : 0.4 }}
          />
        );
      })}
    </div>
  );
}
