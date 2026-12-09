"use client";

import { motion } from "motion/react";
import { fadeUp, stagger } from "@/lib/motion";

export function FadeUp({ children, delay = 0, className, as = "div" }: { children: React.ReactNode; delay?: number; className?: string; as?: "div" | "section" | "li" }) {
  const Comp = motion[as];
  return (
    <Comp className={className} initial="hidden" animate="show" variants={fadeUp} transition={{ delay }}>
      {children}
    </Comp>
  );
}

/** Staggered entrance for lists and card groups on first load. */
export function Stagger({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={stagger}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={fadeUp}>
      {children}
    </motion.div>
  );
}
