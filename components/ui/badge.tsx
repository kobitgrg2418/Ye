import { cn } from "@/lib/utils";

const tones = {
  watch: "bg-warn-bg text-warn-fg",
  optimal: "bg-[var(--lime)] text-[#121310]",
  low: "bg-bad-bg text-bad-fg",
  neutral: "bg-muted text-fg-muted",
  dark: "bg-ink text-ink-fg",
  glass: "bg-white/15 text-white",
} as const;

export function Badge({ tone = "neutral", className, children }: { tone?: keyof typeof tones; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-pill px-2.5 text-[12px] font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ background: color }} />;
}
