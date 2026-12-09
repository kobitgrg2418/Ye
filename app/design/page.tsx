import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TickRuler } from "@/components/motion/progress";

export const metadata = { title: "Design system · ye" };

const SCALE = [
  ["t-display", "88 / 88 / 300 / -0.05em", "31.6"],
  ["t-stat", "56 / 56 / 300 / -0.045em", "6.5 h"],
  ["t-large", "44 / 46 / 500 / -0.04em", "Good morning, Kobit."],
  ["t-title", "22 / 28 / 600 / -0.02em", "Today's plan"],
  ["t-headline", "17 / 22 / 600 / -0.01em", "Biomarkers to watch"],
  ["t-body", "15 / 22 / 400", "Re-tuned after your October panel."],
  ["t-callout", "13 / 18 / 400, muted", "Dr. Amara Osei usually replies in minutes."],
  ["t-caption", "11 / 14 / 500 mono / 0.08em", "Sunday, 26 October"],
] as const;

const COLORS = [
  ["canvas", "bg-canvas"],
  ["surface", "bg-surface"],
  ["soft", "bg-soft"],
  ["muted", "bg-muted"],
  ["ink", "bg-ink"],
  ["accent", "bg-accent"],
  ["accent-soft", "bg-accent-soft"],
  ["warn", "bg-warn-bg"],
  ["bad", "bg-bad-bg"],
] as const;

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1080px] space-y-8 px-4 py-12 md:px-8">
      <header>
        <p className="t-caption">Dev only</p>
        <h1 className="t-large mt-3">ye design system</h1>
      </header>

      <Card>
        <h2 className="t-title mb-6">Type scale</h2>
        <div className="space-y-5">
          {SCALE.map(([cls, spec, sample]) => (
            <div key={cls} className="grid items-baseline gap-2 sm:grid-cols-[220px_1fr]">
              <p className="font-mono text-[12px] text-fg-muted">{cls}<br />{spec}</p>
              <p className={cls}>{sample}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="t-title mb-6">Colour</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          {COLORS.map(([name, cls]) => (
            <div key={name}>
              <div className={`${cls} h-16 rounded-tile border border-line`} />
              <p className="t-callout mt-2">{name}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="t-title mb-6">Buttons and tags</h2>
          <div className="flex flex-wrap gap-2">
            <Button>Primary</Button>
            <Button variant="accent">Accent</Button>
            <Button variant="soft">Soft</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Badge tone="watch">Watch</Badge>
            <Badge tone="optimal">Optimal</Badge>
            <Badge tone="low">Low</Badge>
            <Badge>Neutral</Badge>
          </div>
        </Card>
        <Card>
          <h2 className="t-title mb-6">Inputs</h2>
          <div className="space-y-3">
            <input aria-label="Sample" className="h-10 w-full rounded-field bg-muted/70 px-3.5 outline-none focus:ring-2 focus:ring-fg/20" placeholder="Borderless, gray-filled" />
            <input aria-label="Invalid sample" aria-invalid className="h-10 w-full rounded-field bg-muted/70 px-3.5 outline-none ring-2 ring-bad-fg/40" defaultValue="Invalid state" />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card tone="hero" className="min-h-[260px]">
          <h2 className="t-title">Hero card</h2>
          <p className="mt-10 text-[88px] font-light leading-[88px] tracking-[-0.05em]">72%</p>
          <div className="mt-6 text-white"><TickRuler value={72} max={150} color="#fff" /></div>
        </Card>
        <Card tone="muted">
          <h2 className="t-title">Muted card</h2>
          <p className="t-callout mt-1">Used for the assistant and secondary surfaces.</p>
        </Card>
      </div>
    </div>
  );
}
