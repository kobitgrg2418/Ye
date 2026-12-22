import { beforeEach, describe, expect, it } from "vitest";
import { inkFor, parseHex, readHex, setBrand, toHex } from "@/lib/theme-color";

describe("theme colour", () => {
  beforeEach(() => setBrand(null));

  it("converts between RGB and hex", () => {
    expect(toHex([65, 105, 225])).toBe("#4169e1");
    expect(parseHex("#4169E1")).toEqual([65, 105, 225]);
    expect(parseHex("blue")).toBeNull();
  });

  it("picks readable text for light and dark colours", () => {
    expect(inkFor([65, 105, 225])).toBe("#ffffff");
    expect(inkFor([250, 220, 40])).toBe("#111526");
  });

  it("saves, applies and resets the colour", () => {
    setBrand([10, 20, 30]);
    expect(readHex()).toBe("#0a141e");
    expect(document.documentElement.style.getPropertyValue("--brand")).toBe("#0a141e");
    setBrand(null);
    expect(readHex()).toBe("#4169e1");
  });
});
