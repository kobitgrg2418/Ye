import { cn } from "@/lib/utils";

export function Card({
  tone = "white",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { tone?: "white" | "muted" | "hero" }) {
  return (
    <div className={cn(tone === "white" && "card", tone === "muted" && "card-soft", tone === "hero" && "hero p-6", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className }: { title: string; subtitle?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="t-title">{title}</h2>
        {subtitle && <p className="t-callout mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Caption({ children, className, dot }: { children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <p className={cn("t-caption flex items-center gap-2", className)}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-good" />}
      {children}
    </p>
  );
}

export function EmptyState({ text, action }: { text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-8">
      <p className="t-callout">{text}</p>
      {action}
    </div>
  );
}
