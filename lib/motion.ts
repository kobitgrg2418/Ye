import type { Transition, Variants } from "motion/react";

/** Shared motion tokens. Calm, fast, never decorative. */
export const ease = [0.2, 0.8, 0.2, 1] as const;
export const duration = { fast: 0.15, base: 0.25, slow: 0.4 } as const;
export const spring: Transition = { type: "spring", stiffness: 400, damping: 34 };
export const tween: Transition = { duration: duration.base, ease };

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: tween },
  exit: { opacity: 0, transition: { duration: duration.fast, ease } },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: tween },
  exit: { opacity: 0, y: 4, transition: { duration: duration.fast, ease } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  show: { opacity: 1, scale: 1, transition: tween },
  exit: { opacity: 0, scale: 0.98, transition: { duration: duration.fast, ease } },
};

export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } },
};

/** Row that collapses its height on exit (lists, subtasks). */
export const collapse: Variants = {
  hidden: { opacity: 0, height: 0 },
  show: { opacity: 1, height: "auto", transition: tween },
  exit: { opacity: 0, height: 0, transition: { duration: duration.fast, ease } },
};
