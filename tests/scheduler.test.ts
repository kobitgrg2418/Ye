import { describe, expect, it } from "vitest";
import { findConflicts, mergeIntervals, repairPlan, subtractIntervals, type PlanBlock } from "@/lib/scheduler";
import { MINUTE, zonedToUtc } from "@/lib/time";

const DAY = "2026-12-08";
const at = (hhmm: string, day = DAY) => zonedToUtc(day, hhmm).getTime();
const win = (day = DAY) => ({ start: at("07:00", day), end: at("22:00", day) });
const block = (start: string, end: string, extra: Partial<PlanBlock> = {}): PlanBlock => ({
  taskId: "t1",
  title: "Report",
  start: at(start),
  end: at(end),
  kind: "focus",
  reason: "",
  ...extra,
});
const base = { windowFor: () => win(), breakMinutes: 10, breakEveryMinutes: 90 };

describe("intervals", () => {
  it("merges overlapping intervals", () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 6 }, { start: 10, end: 12 }])).toEqual([
      { start: 1, end: 8 },
      { start: 10, end: 12 },
    ]);
  });

  it("computes free slots around busy time", () => {
    const free = subtractIntervals({ start: 0, end: 100 }, [{ start: 20, end: 40 }, { start: 90, end: 120 }]);
    expect(free).toEqual([{ start: 0, end: 20 }, { start: 40, end: 90 }]);
  });

  it("finds conflicts between overlapping events", () => {
    const pairs = findConflicts([
      { id: "a", start: 0, end: 10 },
      { id: "b", start: 5, end: 15 },
      { id: "c", start: 20, end: 30 },
    ]);
    expect(pairs).toEqual([["a", "b"]]);
  });
});

describe("repairPlan", () => {
  const fixed = [{ start: at("10:00"), end: at("17:00") }];

  it("keeps a valid block untouched", () => {
    const r = repairPlan([block("18:00", "19:00")], { ...base, fixed });
    expect(r.blocks).toHaveLength(1);
    expect(r.blocks[0].start).toBe(at("18:00"));
    expect(r.unscheduled).toHaveLength(0);
  });

  it("never overlaps fixed events", () => {
    const r = repairPlan([block("09:30", "11:00")], { ...base, fixed });
    for (const b of r.blocks) expect(b.start >= at("17:00") || b.end <= at("10:00")).toBe(true);
    expect(r.blocks.length).toBeGreaterThan(0);
  });

  it("moves blocks that start before the working window", () => {
    const r = repairPlan([block("05:00", "06:00")], { ...base, fixed: [] });
    expect(r.blocks[0].start).toBeGreaterThanOrEqual(at("07:00"));
  });

  it("drops a block when nothing fits inside the window", () => {
    const r = repairPlan([block("21:30", "23:30")], { ...base, fixed: [{ start: at("07:00"), end: at("21:45") }] });
    expect(r.blocks).toHaveLength(0);
    expect(r.unscheduled[0].reason).toMatch(/No free time/);
  });

  it("rejects hallucinated task ids", () => {
    const r = repairPlan([block("18:00", "19:00", { taskId: "ghost" })], { ...base, fixed, knownTaskIds: new Set(["t1"]) });
    expect(r.blocks).toHaveLength(0);
    expect(r.unscheduled[0].reason).toMatch(/does not exist/);
  });

  it("splits long runs and inserts a break", () => {
    const r = repairPlan([block("17:00", "20:00")], { ...base, fixed });
    const focus = r.blocks.filter((b) => b.kind === "focus");
    const breaks = r.blocks.filter((b) => b.kind === "break");
    expect(focus.length).toBeGreaterThanOrEqual(2);
    expect(breaks.length).toBeGreaterThanOrEqual(1);
    expect(breaks[0].end - breaks[0].start).toBe(10 * MINUTE);
    for (const f of focus) expect(f.end - f.start).toBeLessThanOrEqual(90 * MINUTE);
  });

  it("caps time per task at its remaining estimate", () => {
    const r = repairPlan([block("18:00", "20:00")], { ...base, fixed, taskBudgetMinutes: { t1: 60 } });
    const total = r.blocks.filter((b) => b.kind === "focus").reduce((n, b) => n + (b.end - b.start), 0);
    expect(total).toBeLessThanOrEqual(60 * MINUTE);
  });

  it("allows internship tasks inside the shift but not study tasks", () => {
    const opts = { ...base, fixed, fixedForWork: [], workTaskIds: new Set(["work"]) };
    const work = repairPlan([block("11:00", "12:00", { taskId: "work" })], opts);
    expect(work.blocks[0].start).toBe(at("11:00"));
    const study = repairPlan([block("11:00", "12:00", { taskId: "study" })], opts);
    expect(study.blocks[0].start).toBeGreaterThanOrEqual(at("17:00"));
  });

  it("does not place anything before notBefore", () => {
    const r = repairPlan([block("08:00", "09:00")], { ...base, fixed: [], notBefore: at("12:00") });
    expect(r.blocks[0].start).toBeGreaterThanOrEqual(at("12:00"));
  });

  it("never lets two blocks overlap each other", () => {
    const r = repairPlan([block("18:00", "19:30"), block("18:30", "19:30", { taskId: "t2", title: "Lab" })], { ...base, fixed });
    const sorted = [...r.blocks].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end);
  });
});
