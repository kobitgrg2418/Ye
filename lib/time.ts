import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/** App timezone. NEXT_PUBLIC_APP_TIMEZONE is injected from APP_TIMEZONE by next.config.ts. */
export const TZ: string = process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Asia/Kathmandu";

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** yyyy-MM-dd for the given instant, as seen in the app timezone. */
export function localDateKey(d: Date | string | number, tz: string = TZ): string {
  return formatInTimeZone(new Date(d), tz, "yyyy-MM-dd");
}

export function localTime(d: Date | string | number, tz: string = TZ): string {
  return formatInTimeZone(new Date(d), tz, "HH:mm");
}

export function formatLocal(d: Date | string | number, pattern: string, tz: string = TZ): string {
  return formatInTimeZone(new Date(d), tz, pattern);
}

/** Minutes since local midnight. */
export function minutesOfDay(d: Date | string | number, tz: string = TZ): number {
  const [h, m] = localTime(d, tz).split(":").map(Number);
  return h * 60 + m;
}

/** Convert a local calendar day + HH:mm to a UTC instant. */
export function zonedToUtc(dateKey: string, hhmm: string, tz: string = TZ): Date {
  return fromZonedTime(`${dateKey}T${hhmm}:00`, tz);
}

export function dayStartUtc(dateKey: string, tz: string = TZ): Date {
  return zonedToUtc(dateKey, "00:00", tz);
}

/** Start of the next local day (exclusive end). */
export function dayEndUtc(dateKey: string, tz: string = TZ): Date {
  return dayStartUtc(addDaysKey(dateKey, 1), tz);
}

/** End of the local day as the last representable minute. */
export function endOfDayUtc(dateKey: string, tz: string = TZ): Date {
  return new Date(dayEndUtc(dateKey, tz).getTime() - 1);
}

function keyToUtcDate(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function addDaysKey(key: string, n: number): string {
  const d = keyToUtcDate(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOfKey(key: string): number {
  return keyToUtcDate(key).getUTCDay();
}

/** The app week starts on Sunday. */
export function weekStartKey(key: string): string {
  return addDaysKey(key, -weekdayOfKey(key));
}

/** Sunday..Saturday keys of the week containing `key`. */
export function weekKeys(key: string): string[] {
  const s = weekStartKey(key);
  return Array.from({ length: 7 }, (_, i) => addDaysKey(s, i));
}

/** Working days: Sunday..Friday. Saturday is the day off. */
export function workDayKeys(key: string): string[] {
  return weekKeys(key).slice(0, 6);
}

export function isDayOff(key: string): boolean {
  return weekdayOfKey(key) === 6;
}

export function todayKey(tz: string = TZ): string {
  return localDateKey(new Date(), tz);
}

export function monthGridKeys(key: string): string[] {
  const first = `${key.slice(0, 7)}-01`;
  const start = weekStartKey(first);
  return Array.from({ length: 42 }, (_, i) => addDaysKey(start, i));
}

export function diffDaysKeys(a: string, b: string): number {
  return Math.round((keyToUtcDate(a).getTime() - keyToUtcDate(b).getTime()) / DAY);
}

/** 'yyyy-MM-ddTHH:mm' (for datetime-local inputs) from a UTC ISO string. */
export function isoToLocalInput(iso: string | null | undefined, tz: string = TZ): string {
  if (!iso) return "";
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd'T'HH:mm");
}

/** UTC ISO from a datetime-local input value. */
export function localInputToIso(value: string, tz: string = TZ): string | null {
  if (!value) return null;
  const d = fromZonedTime(`${value}:00`.slice(0, 19), tz);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToHhmm(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function relativeDue(iso: string, now: Date = new Date()): { label: string; level: "overdue" | "today" | "soon" | "later" } {
  const due = new Date(iso);
  const diffH = (due.getTime() - now.getTime()) / HOUR;
  if (diffH < 0) return { label: `${Math.max(1, Math.round(-diffH / 24) || 0) === 0 ? "Overdue" : "Overdue"}`, level: "overdue" };
  if (localDateKey(due) === localDateKey(now)) return { label: `Today ${localTime(due)}`, level: "today" };
  if (diffH < 48) return { label: `Tomorrow ${localTime(due)}`, level: "soon" };
  return { label: formatLocal(due, "EEE d MMM"), level: "later" };
}
