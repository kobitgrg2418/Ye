"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP, GSAP_EASE } from "@/lib/gsap";

/** Number that counts up with GSAP. Re-animates when `value` changes. */
export function CountUp({ value, decimals = 0, suffix = "", className, duration = 0.9 }: { value: number; decimals?: number; suffix?: string; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  const fmt = (n: number) => n.toFixed(decimals) + suffix;

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (prefersReducedMotion()) {
        el.textContent = fmt(value);
        last.current = value;
        return;
      }
      const state = { n: last.current };
      gsap.fromTo(
        el,
        { y: 8, scale: 0.94 },
        { y: 0, scale: 1, duration: 0.7, ease: "back.out(1.5)", transformOrigin: "left bottom" },
      );
      gsap.to(state, {
        n: value,
        duration,
        ease: GSAP_EASE,
        onUpdate: () => {
          el.textContent = fmt(state.n);
        },
        onComplete: () => {
          last.current = value;
        },
      });
    },
    { dependencies: [value], scope: ref },
  );

  return (
    <span ref={ref} className={className} aria-label={fmt(value)}>
      {fmt(0)}
    </span>
  );
}
