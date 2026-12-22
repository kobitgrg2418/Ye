"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Words rise and settle one after another. */
export function KineticText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(() => {
    if (still()) return;
    gsap.fromTo("[data-word]", { yPercent: 110, rotate: 7 }, { yPercent: 0, rotate: 0, duration: 0.9, ease: "back.out(1.6)", stagger: 0.07 });
  }, { scope: ref, dependencies: [text], revertOnUpdate: true });
  return (
    <span ref={ref} className={className}>
      {text.split(" ").map((w, i) => (
        <span key={i}>
          <span className="inline-block overflow-hidden pb-1 align-bottom">
            <span data-word className="inline-block">{w}</span>
          </span>{" "}
        </span>
      ))}
    </span>
  );
}

/** Nav drops in; buttons in it lean toward the pointer. */
export function useNavMotion() {
  const ref = useRef<HTMLElement>(null);
  useGSAP((_, contextSafe) => {
    const root = ref.current;
    if (!root || still()) return;
    gsap.from(root.firstElementChild, { y: -40, opacity: 0, duration: 0.8, ease: "power4.out" });
    const cleanups = Array.from(root.querySelectorAll<HTMLElement>("button")).map((el) => {
      const x = gsap.quickTo(el, "x", { duration: 0.4, ease: "power3" });
      const move = contextSafe!((e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.2);
      });
      const leave = contextSafe!(() => x(0));
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
    });
    return () => cleanups.forEach((c) => c());
  }, { scope: ref });
  return ref;
}
