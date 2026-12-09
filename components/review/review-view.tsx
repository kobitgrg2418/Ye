"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { gsap, GSAP_EASE, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import type { ReviewFacts } from "@/lib/types";
import { addDaysKey, formatLocal, todayKey, weekStartKey } from "@/lib/time";
import type { AiReview } from "@/lib/validators/ai";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Tip } from "@/components/ui/tooltip";
import { CountUp } from "@/components/motion/count-up";
import { useUI } from "@/components/layout/ui-context";

const BARS: { key: keyof ReviewFacts["hours"]; label: string; color: string }[] = [
  { key: "university", label: "University", color: "#6f8fd0" },
  { key: "internship", label: "Internship", color: "#4aa38a" },
  { key: "personal", label: "Personal", color: "#c77fa6" },
];

function HoursBars({ hours }: { hours: ReviewFacts["hours"] }) {
  const root = useRef<HTMLDivElement>(null);
  const max = Math.max(1, ...Object.values(hours));
  useGSAP(
    () => {
      const bars = root.current?.querySelectorAll("[data-bar]");
      if (!bars?.length || prefersReducedMotion()) return;
      gsap.from(bars, { scaleX: 0, transformOrigin: "left center", duration: 0.8, ease: GSAP_EASE, stagger: 0.1, scrollTrigger: { trigger: root.current, start: "top 92%", once: true } });
      ScrollTrigger.refresh();
    },
    { dependencies: [hours.university, hours.internship, hours.personal], scope: root, revertOnUpdate: true },
  );
  return (
    <div ref={root} className="mt-6 space-y-5">
      {BARS.map((b) => (
        <div key={b.key}>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[14px] font-medium">{b.label}</span>
            <span className="text-[28px] font-light leading-[28px] tracking-[-0.04em] tnum">{hours[b.key]}<span className="ml-1 text-[12px] text-fg-muted">h</span></span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div data-bar className="h-full rounded-full" style={{ width: `${(hours[b.key] / max) * 100}%`, background: b.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReviewView() {
  const ui = useUI();
  const [weekOf, setWeekOf] = useState(todayKey());
  const [review, setReview] = useState<AiReview | null>(null);
  const start = weekStartKey(weekOf);
  const facts = useQuery({ queryKey: ["review-facts", start], queryFn: async () => (await api<{ facts: ReviewFacts }>(`/api/ai/weekly-review?weekOf=${start}`)).facts });
  const gen = useMutation({
    mutationFn: () => api<{ review: AiReview }>("/api/ai/weekly-review", { body: { weekOf: start } }),
    onSuccess: (r) => setReview(r.review),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't write the review."),
  });
  const f = facts.data;
  const shift = (n: number) => {
    setWeekOf(addDaysKey(start, n * 7));
    setReview(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-caption">Weekly review</p>
          <h1 className="t-large mt-2">{formatLocal(`${start}T06:00:00Z`, "d MMM")} to {formatLocal(`${addDaysKey(start, 5)}T06:00:00Z`, "d MMM")}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="soft" size="icon" aria-label="Previous week" onClick={() => shift(-1)}><ChevronLeft className="size-[18px]" strokeWidth={1.5} /></Button>
          <Button variant="soft" size="icon" aria-label="Next week" onClick={() => shift(1)}><ChevronRight className="size-[18px]" strokeWidth={1.5} /></Button>
          <Tip label={ui.aiReason} disabled={ui.aiReady}>
            <span><Button variant="accent" loading={gen.isPending} disabled={!ui.aiReady} onClick={() => gen.mutate()}><Sparkles className="size-4" strokeWidth={1.75} /> Write my review</Button></span>
          </Tip>
        </div>
      </div>

      {review && (
        <Card tone="hero" className="space-y-6 p-6 sm:p-8">
          <h2 className="text-[28px] font-medium leading-[32px] tracking-[-0.03em] sm:text-[36px] sm:leading-[40px]">{review.headline}</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="t-caption !text-white/60">Wins</p>
              <ul className="mt-2 space-y-1.5 text-[14px]">{review.wins.length ? review.wins.map((w) => <li key={w}>{w}</li>) : <li className="text-white/60">Nothing recorded.</li>}</ul>
            </div>
            <div>
              <p className="t-caption !text-white/60">Slipped</p>
              <ul className="mt-2 space-y-1.5 text-[14px]">{review.slipped.length ? review.slipped.map((w) => <li key={w}>{w}</li>) : <li className="text-white/60">Nothing slipped.</li>}</ul>
            </div>
          </div>
          <div>
            <p className="t-caption !text-white/60">Next week</p>
            <ol className="mt-2 space-y-2">
              {review.suggestions.map((s, i) => (
                <li key={s} className="flex gap-3 rounded-field bg-white/10 px-4 py-3 text-[14px]"><span className="font-mono text-accent tnum">{i + 1}</span>{s}</li>
              ))}
            </ol>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader title="Hours by area" subtitle="Calendar time that has already happened." />
          {f ? <HoursBars hours={f.hours} /> : <p className="t-callout mt-6">Loading…</p>}
        </Card>
        <Card className="lg:col-span-3">
          <h2 className="t-title">Done</h2>
          <p className="mt-6"><CountUp value={f?.done.length ?? 0} className="t-stat" /></p>
          <p className="t-callout mt-2">{f ? `${f.workLogHours} h in work logs` : ""}</p>
          <ul className="t-callout mt-4 space-y-1">{f?.done.slice(0, 5).map((d) => <li key={d} className="truncate">{d}</li>)}</ul>
        </Card>
        <Card tone="muted" className="lg:col-span-4">
          <h2 className="t-title">Slipped</h2>
          <p className="mt-6"><CountUp value={f?.slipped.length ?? 0} className="t-stat" /></p>
          <ul className="t-callout mt-4 space-y-1">{f?.slipped.slice(0, 5).map((d) => <li key={d} className="truncate">{d}</li>)}{f && f.slipped.length === 0 && <li>Nothing overdue from this week.</li>}</ul>
        </Card>
        <Card className="lg:col-span-6">
          <CardHeader title="Blockers you logged" />
          <ul className="mt-3 space-y-2 text-[14px]">{f?.blockers.length ? f.blockers.map((b) => <li key={b}>{b}</li>) : <li className="t-callout">None this week.</li>}</ul>
        </Card>
        <Card className="lg:col-span-6">
          <CardHeader title="Due next week" />
          <ul className="mt-3 space-y-2 text-[14px]">{f?.nextWeekDue.length ? f.nextWeekDue.map((b) => <li key={b}>{b}</li>) : <li className="t-callout">Nothing yet.</li>}</ul>
        </Card>
      </div>
    </div>
  );
}
