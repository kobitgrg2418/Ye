"use client";

import { useAiHealth } from "@/lib/hooks";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function AiStatus({ className }: { className?: string }) {
  const { data, isLoading } = useAiHealth();
  const status = data?.status ?? "offline";
  const label = isLoading ? "AI…" : status === "online" ? "AI online" : status === "model_missing" ? "Model missing" : "AI offline";
  const dot = status === "online" ? "bg-good" : status === "model_missing" ? "bg-orange-400" : "bg-fg-faint";
  const tip =
    status === "online" ? (
      <>Using {data?.model}</>
    ) : status === "model_missing" ? (
      <>
        Model “{data?.model}” isn&apos;t installed. Run <code className="font-mono">{data?.fix}</code>
      </>
    ) : (
      <>
        Ollama isn&apos;t reachable. Start it with <code className="font-mono">ollama serve</code>. The calendar and tasks still work.
      </>
    );
  return (
    <Tip label={tip}>
      <span className={cn("inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-pill bg-muted/70 px-3 text-[12px] font-medium", className)}>
        <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />
        {label}
      </span>
    </Tip>
  );
}
