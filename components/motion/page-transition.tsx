"use client";

import { motion } from "motion/react";
import { duration, ease } from "@/lib/motion";

/** Route enter transition: fade plus an 8px slide (mounted from app/(dashboard)/template.tsx). */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease }}>
      {children}
    </motion.div>
  );
}
