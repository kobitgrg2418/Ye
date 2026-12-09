import { describe, expect, it } from "vitest";
import { layoutLanes } from "@/lib/calendar-layout";
import { addDaysKey, isoToLocalInput, localInputToIso, localTime, weekKeys, weekdayOfKey, weekStartKey, workDayKeys, zonedToUtc } from "@/lib/time";

describe("layoutLanes", () => {
  it("puts non-overlapping items in one lane", () => {
    expect(layoutLanes([{ start: 0, end: 10 }, { start: 10, end: 20 }])).toEqual([{ lane: 0, lanes: 1 }, { lane: 0, lanes: 1 }]);
  });
  it("splits overlapping items across lanes", () => {
    const r = layoutLanes([{ start: 0, end: 60 }, { start: 30, end: 90 }, { start: 100, end: 120 }]);
    expect(r[0]).toEqual({ lane: 0, lanes: 2 });
    expect(r[1]).toEqual({ lane: 1, lanes: 2 });
    expect(r[2]).toEqual({ lane: 0, lanes: 1 });
  });
});

describe("week helpers (Sunday to Friday, Saturday off)", () => {
  it("starts the week on Sunday", () => {
    expect(weekStartKey("2026-12-08")).toBe("2026-12-06");
    expect(weekdayOfKey("2026-12-06")).toBe(0);
    expect(weekKeys("2026-12-12")[0]).toBe("2026-12-06");
  });
  it("has six working days", () => {
    expect(workDayKeys("2026-12-08")).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
  });
  it("converts between Kathmandu local inputs and UTC", () => {
    expect(zonedToUtc("2026-12-08", "07:00").toISOString()).toBe("2026-12-08T01:15:00.000Z");
    expect(localTime("2026-12-08T01:15:00.000Z")).toBe("07:00");
    const iso = localInputToIso("2026-12-08T07:00");
    expect(iso).toBe("2026-12-08T01:15:00.000Z");
    expect(isoToLocalInput(iso)).toBe("2026-12-08T07:00");
    expect(addDaysKey("2026-12-31", 1)).toBe("2027-01-01");
  });
});
