"use client";

import { useState } from "react";
import { CalendarClock, CalendarRange, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import type { PlanProposal } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { useUI } from "@/components/layout/ui-context";

type Kind = "plan-day" | "plan-week" | "replan";

/** Plan my day / week / re-plan / quick add. Every button disables itself with a tooltip when Ollama is down. */
export function AiActions({ variant = "soft", className }: { variant?: "soft" | "ghost"; className?: string }) {
  const ui = useUI();
  const [busy, setBusy] = useState<Kind | null>(null);

  async function run(kind: Kind) {
    setBusy(kind);
    try {
      ui.showPlan(await api<PlanProposal>(`/api/ai/${kind}`, { body: {} }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The assistant couldn't plan that.");
    } finally {
      setBusy(null);
    }
  }

  const items: { kind: Kind | "quick"; label: string; icon: React.ReactNode }[] = [
    { kind: "plan-day", label: "Plan my day", icon: <CalendarClock className="size-4" strokeWidth={1.5} /> },
    { kind: "plan-week", label: "Plan my week", icon: <CalendarRange className="size-4" strokeWidth={1.5} /> },
    { kind: "replan", label: "Re-plan", icon: <RotateCcw className="size-4" strokeWidth={1.5} /> },
    { kind: "quick", label: "Quick add", icon: <Sparkles className="size-4" strokeWidth={1.5} /> },
  ];

  return (
    <div className={className ?? "flex flex-wrap gap-2"}>
      {items.map((it) => (
        <Tip key={it.kind} label={ui.aiReason} disabled={ui.aiReady}>
          <span>
            <Button
              variant={variant}
              size="sm"
              disabled={!ui.aiReady || (busy !== null && busy !== it.kind)}
              loading={busy === it.kind}
              onClick={() => (it.kind === "quick" ? ui.openQuickAdd() : run(it.kind))}
            >
              {busy !== it.kind && it.icon}
              {it.label}
            </Button>
          </span>
        </Tip>
      ))}
    </div>
  );
}
