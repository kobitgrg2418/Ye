"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { EVENT_COLORS } from "@/lib/constants";
import { useInvalidateData } from "@/lib/hooks";
import { formatLocal, localDateKey, localTime } from "@/lib/time";
import type { PlanProposal } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dot } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";

const ENDPOINT = { day: "plan-day", week: "plan-week", replan: "replan" } as const;
const TITLE = { day: "Proposed plan for today", week: "Proposed plan for the week", replan: "Proposed re-plan" } as const;

function Body({ initial, onClose }: { initial: PlanProposal; onClose: () => void }) {
  const invalidate = useInvalidateData();
  const [proposal, setProposal] = useState(initial);
  // Everything starts selected; we only track what the user unticks.
  const [unticked, setUnticked] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<"accept" | "regen" | null>(null);
  const selected = useMemo(() => new Set(proposal.blocks.filter((b) => b.kind !== "break" && !unticked.has(b.id)).map((b) => b.id)), [proposal, unticked]);

  const byDay = useMemo(() => {
    const m = new Map<string, PlanProposal["blocks"]>();
    for (const b of proposal.blocks) m.set(localDateKey(b.start), [...(m.get(localDateKey(b.start)) ?? []), b]);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [proposal]);

  const focus = proposal.blocks.filter((b) => b.kind !== "break");
  const hours = focus.filter((b) => selected.has(b.id)).reduce((n, b) => n + (Date.parse(b.end) - Date.parse(b.start)) / 3_600_000, 0);

  async function accept(all: boolean) {
    const chosen = proposal.blocks.filter((b) => {
      if (b.kind !== "break") return all || selected.has(b.id);
      // keep a break only if a chosen block sits right before it
      return proposal.blocks.some((x) => x.kind !== "break" && x.end === b.start && (all || selected.has(x.id)));
    });
    if (!chosen.some((b) => b.kind !== "break")) {
      toast.error("Select at least one block.");
      return;
    }
    setBusy("accept");
    try {
      await api("/api/ai/accept-plan", { body: { kind: proposal.kind, summary: proposal.summary, blocks: chosen } });
      toast.success(`Added ${chosen.length} blocks to your calendar`);
      void invalidate();
      window.dispatchEvent(new CustomEvent("ye:plan-accepted"));
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the plan.");
      setBusy(null);
    }
  }

  async function regenerate() {
    setBusy("regen");
    try {
      setProposal(await api<PlanProposal>(`/api/ai/${ENDPOINT[proposal.kind]}`, { body: {} }));
      setUnticked(new Set());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't regenerate.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <p className="t-body">{proposal.summary}</p>
      {proposal.changes && proposal.changes.length > 0 && (
        <ul className="t-callout list-disc space-y-1 pl-5">
          {proposal.changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}

      {byDay.length === 0 && <p className="t-callout">The assistant couldn&apos;t fit anything. See below.</p>}
      {byDay.map(([day, blocks]) => (
        <section key={day} aria-label={day}>
          <p className="t-caption mb-2">{formatLocal(`${day}T06:00:00Z`, "EEEE d MMM")}</p>
          <ul className="space-y-1">
            {blocks.map((b) =>
              b.kind === "break" ? (
                <li key={b.id} className="t-callout flex items-center gap-3 pl-9">
                  <span className="font-mono text-[12px]">{localTime(b.start)}</span> Break
                </li>
              ) : (
                <li key={b.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-field px-2 py-2 hover:bg-muted/60">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-[var(--ink)]"
                      checked={selected.has(b.id)}
                      onChange={(e) =>
                        setUnticked((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.delete(b.id);
                          else n.add(b.id);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[15px] font-medium">
                        <Dot color={EVENT_COLORS.assignment_work} />
                        <span className="truncate">{b.title}</span>
                      </span>
                      <span className="t-callout block">{b.reason}</span>
                    </span>
                    <span className="font-mono text-[12px] text-fg-muted tnum">
                      {localTime(b.start)}-{localTime(b.end)}
                    </span>
                  </label>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}

      {proposal.unscheduled.length > 0 && (
        <section>
          <p className="t-caption mb-2">Didn&apos;t fit</p>
          <ul className="space-y-1.5">
            {proposal.unscheduled.map((u, i) => (
              <li key={`${u.title}-${i}`} className="t-callout">
                <span className="font-medium text-fg">{u.title}</span>: {u.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
      {proposal.adjustments.length > 0 && <p className="t-callout">Adjusted automatically: {proposal.adjustments.join(" ")}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Button variant="ghost" onClick={regenerate} loading={busy === "regen"} disabled={busy === "accept"}>
          <RefreshCw className="size-4" strokeWidth={1.5} /> Regenerate
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => accept(false)} disabled={busy !== null || selected.size === 0}>
            Accept selected ({selected.size}, {hours.toFixed(1)} h)
          </Button>
          <Button variant="accent" onClick={() => accept(true)} loading={busy === "accept"} disabled={busy === "regen" || focus.length === 0}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PlanPreviewDialog({ proposal, onClose }: { proposal: PlanProposal | null; onClose: () => void }) {
  return (
    <Modal open={!!proposal} onOpenChange={(o) => !o && onClose()} title={proposal ? TITLE[proposal.kind] : ""} description="Nothing is added to your calendar until you accept." size="lg">
      {proposal && <Body key={proposal.blocks.map((b) => b.id).join("")} initial={proposal} onClose={onClose} />}
    </Modal>
  );
}
