import { describe, expect, it } from "vitest";
import { expandEvents, type RecurringEvent } from "@/lib/recurrence";
import { localDateKey, localTime, zonedToUtc } from "@/lib/time";

const mk = (over: Partial<RecurringEvent> & { start?: string; end?: string }): RecurringEvent => ({
  id: "e1",
  startsAt: zonedToUtc("2026-12-06", over.start ?? "07:00").toISOString(), // Sunday
  endsAt: zonedToUtc("2026-12-06", over.end ?? "08:30").toISOString(),
  recurrenceType: "weekly",
  recurrenceDays: [0, 3],
  recurrenceUntil: null,
  ...over,
});

const range = (a: string, b: string) => [zonedToUtc(a, "00:00").toISOString(), zonedToUtc(b, "00:00").toISOString()] as const;

describe("expandEvents", () => {
  it("returns single events that overlap the range", () => {
    const e = mk({ recurrenceType: "none", recurrenceDays: [] });
    expect(expandEvents([e], ...range("2026-12-06", "2026-12-07"))).toHaveLength(1);
    expect(expandEvents([e], ...range("2026-12-08", "2026-12-09"))).toHaveLength(0);
  });

  it("expands weekly days and keeps local time of day", () => {
    const occ = expandEvents([mk({})], ...range("2026-12-06", "2026-12-20"));
    expect(occ.map((o) => localDateKey(o.start))).toEqual(["2026-12-06", "2026-12-09", "2026-12-13", "2026-12-16"]);
    expect(new Set(occ.map((o) => localTime(o.start)))).toEqual(new Set(["07:00"]));
    expect(occ.every((o) => o.recurring)).toBe(true);
  });

  it("expands daily events", () => {
    const occ = expandEvents([mk({ recurrenceType: "daily", recurrenceDays: [] })], ...range("2026-12-06", "2026-12-09"));
    expect(occ).toHaveLength(3);
  });

  it("stops at the end date", () => {
    const until = zonedToUtc("2026-12-10", "23:59").toISOString();
    const occ = expandEvents([mk({ recurrenceUntil: until })], ...range("2026-12-06", "2026-12-31"));
    expect(occ.map((o) => localDateKey(o.start))).toEqual(["2026-12-06", "2026-12-09"]);
  });

  it("does not generate occurrences before the first one", () => {
    const occ = expandEvents([mk({})], ...range("2026-11-29", "2026-12-06"));
    expect(occ).toHaveLength(0);
  });

  it("gives each occurrence a stable id", () => {
    const [a] = expandEvents([mk({})], ...range("2026-12-06", "2026-12-07"));
    expect(a.occurrenceId).toBe(`e1@${a.start}`);
  });
});
