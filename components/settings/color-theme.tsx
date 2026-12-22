"use client";

import { useSyncExternalStore } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DEFAULT_RGB, parseHex, readHex, setBrand, subscribeBrand, toHex, type Rgb } from "@/lib/theme-color";
import { cn } from "@/lib/utils";

const PRESETS: { name: string; rgb: Rgb }[] = [
  { name: "Royal blue", rgb: DEFAULT_RGB },
  { name: "Violet", rgb: [124, 58, 237] },
  { name: "Rose", rgb: [225, 29, 106] },
  { name: "Crimson", rgb: [190, 24, 50] },
  { name: "Orange", rgb: [255, 138, 31] },
  { name: "Emerald", rgb: [5, 150, 105] },
  { name: "Teal", rgb: [13, 148, 166] },
  { name: "Graphite", rgb: [71, 85, 105] },
];
const CHANNELS = ["Red", "Green", "Blue"] as const;

export function ColorTheme() {
  const hex = useSyncExternalStore(subscribeBrand, readHex, () => toHex(DEFAULT_RGB));
  const rgb = parseHex(hex)!;
  const change = (i: number, value: number) => {
    const next: Rgb = [...rgb];
    next[i] = Math.max(0, Math.min(255, Math.round(value) || 0));
    setBrand(next);
  };

  return (
    <Card>
      <CardHeader
        title="Colour theme"
        subtitle="Saved in this browser."
        action={
          <Button variant="soft" size="sm" onClick={() => setBrand(null)}>
            Reset
          </Button>
        }
      />
      <div className="mt-4 flex h-14 items-end justify-between rounded-field p-3 font-mono text-[12px] text-accent-ink" style={{ background: "var(--accent-gradient)" }}>
        <span className="uppercase">{hex}</span>
        <span>
          rgb({rgb.join(", ")})
        </span>
      </div>

      <div className="mt-4 space-y-2">
        {CHANNELS.map((name, i) => {
          const at = (v: number) => toHex(rgb.map((c, j) => (j === i ? v : c)) as Rgb);
          return (
            <div key={name} className="flex items-center gap-3">
              <span aria-hidden className="w-3 text-[12px] font-semibold text-fg-muted">{name[0]}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb[i]}
                aria-label={name}
                onChange={(e) => change(i, Number(e.target.value))}
                className="rgb-slider min-w-0 flex-1"
                style={{ background: `linear-gradient(90deg, ${at(0)}, ${at(255)})` }}
              />
              <input
                type="number"
                min={0}
                max={255}
                value={rgb[i]}
                aria-label={`${name} value`}
                onChange={(e) => change(i, Number(e.target.value))}
                className="h-8 w-16 rounded-field bg-muted/70 px-2 text-right text-[13px] tnum outline-none focus:ring-2 focus:ring-fg/20"
              />
            </div>
          );
        })}
      </div>

      <p className="t-caption mt-4">Presets</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const on = toHex(p.rgb) === hex;
          return (
            <button
              key={p.name}
              type="button"
              title={p.name}
              aria-label={p.name}
              aria-pressed={on}
              onClick={() => setBrand(p.rgb)}
              className={cn("size-7 rounded-full transition-transform hover:scale-110", on && "ring-2 ring-fg ring-offset-2 ring-offset-surface")}
              style={{ background: toHex(p.rgb) }}
            />
          );
        })}
      </div>
    </Card>
  );
}
