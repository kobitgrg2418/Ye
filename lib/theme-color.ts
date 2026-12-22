export type Rgb = [number, number, number];

export const DEFAULT_RGB: Rgb = [65, 105, 225]; // royal blue
export const STORAGE_KEY = "ye-brand";
const EVENT = "ye:brand";

export const toHex = (rgb: Rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

export function parseHex(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Text colour for a solid brand surface: white unless the colour is too light for it. */
export const inkFor = (rgb: Rgb) => (luminance(rgb) > 0.3 ? "#111526" : "#ffffff");

export function readHex(): string {
  try {
    const hex = localStorage.getItem(STORAGE_KEY);
    if (hex && parseHex(hex)) return hex.toLowerCase();
  } catch {}
  return toHex(DEFAULT_RGB);
}

/** Apply a colour to the page and remember it in this browser. `null` restores royal blue. */
export function setBrand(rgb: Rgb | null) {
  const style = document.documentElement.style;
  if (rgb) {
    style.setProperty("--brand", toHex(rgb));
    style.setProperty("--accent-ink", inkFor(rgb));
  } else {
    style.removeProperty("--brand");
    style.removeProperty("--accent-ink");
  }
  try {
    if (rgb) localStorage.setItem(STORAGE_KEY, toHex(rgb));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeBrand(onChange: () => void) {
  const sync = () => {
    const hex = readHex();
    const rgb = parseHex(hex)!;
    document.documentElement.style.setProperty("--brand", hex);
    document.documentElement.style.setProperty("--accent-ink", inkFor(rgb));
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", sync); // changed in another tab
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", sync);
  };
}

/** Runs in <head> before first paint so a saved colour never flashes blue. Mirrors inkFor. */
export const BRAND_SCRIPT = `try{var h=localStorage.getItem("${STORAGE_KEY}");if(/^#[0-9a-f]{6}$/i.test(h)){var c=[1,3,5].map(function(i){var v=parseInt(h.substr(i,2),16)/255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4)});var s=document.documentElement.style;s.setProperty("--brand",h);s.setProperty("--accent-ink",0.2126*c[0]+0.7152*c[1]+0.0722*c[2]>0.3?"#111526":"#ffffff")}}catch(e){}`;
