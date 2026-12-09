import { addDaysKey, localDateKey, localTime, TZ, weekdayOfKey, zonedToUtc } from "./time";

export type RecurrenceType = "none" | "daily" | "weekly";

export interface RecurringEvent {
  id: string;
  startsAt: string;
  endsAt: string;
  recurrenceType: string;
  recurrenceDays: number[];
  recurrenceUntil: string | null;
}

export type Occurrence<T extends RecurringEvent> = T & {
  /** Stable id for one occurrence: `${eventId}@${startISO}` */
  occurrenceId: string;
  /** Occurrence start/end as UTC ISO (differ from startsAt/endsAt for recurring events). */
  start: string;
  end: string;
  recurring: boolean;
};

/**
 * Expand events into concrete occurrences that overlap [fromIso, toIso).
 * Recurring events keep their local time of day in the app timezone.
 */
export function expandEvents<T extends RecurringEvent>(
  events: T[],
  fromIso: string,
  toIso: string,
  tz: string = TZ,
): Occurrence<T>[] {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  const out: Occurrence<T>[] = [];

  for (const ev of events) {
    const start = Date.parse(ev.startsAt);
    const end = Date.parse(ev.endsAt);
    const duration = end - start;

    if (ev.recurrenceType !== "daily" && ev.recurrenceType !== "weekly") {
      if (start < to && end > from) {
        out.push({ ...ev, occurrenceId: `${ev.id}@${ev.startsAt}`, start: ev.startsAt, end: ev.endsAt, recurring: false });
      }
      continue;
    }

    const masterKey = localDateKey(start, tz);
    const masterTime = localTime(start, tz);
    const until = ev.recurrenceUntil ? Date.parse(ev.recurrenceUntil) : Number.POSITIVE_INFINITY;
    const days = new Set(ev.recurrenceDays);

    // Start one day early so overnight occurrences that spill into the range are found.
    let key = addDaysKey(localDateKey(from, tz), -1);
    const lastKey = localDateKey(to, tz);
    if (key < masterKey) key = masterKey;

    for (; key <= lastKey; key = addDaysKey(key, 1)) {
      if (ev.recurrenceType === "weekly" && !days.has(weekdayOfKey(key))) continue;
      const occStart = zonedToUtc(key, masterTime, tz).getTime();
      if (occStart > until) break;
      const occEnd = occStart + duration;
      if (occStart < to && occEnd > from) {
        const s = new Date(occStart).toISOString();
        out.push({
          ...ev,
          occurrenceId: `${ev.id}@${s}`,
          start: s,
          end: new Date(occEnd).toISOString(),
          recurring: true,
        });
      }
    }
  }

  return out.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
