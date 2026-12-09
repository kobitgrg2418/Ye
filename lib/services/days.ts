import { addDaysKey, todayKey, weekdayOfKey, workDayKeys } from "../time";

/** Work days still ahead (today included). From Saturday on, it rolls to next week's Sunday..Friday. */
export function remainingWorkDays(today: string = todayKey()): string[] {
  const keys = workDayKeys(today).filter((k) => k >= today);
  if (keys.length) return keys;
  return workDayKeys(addDaysKey(today, 1));
}

export function planWeekDays(weekOf?: string, today: string = todayKey()): string[] {
  if (!weekOf) return remainingWorkDays(today);
  return workDayKeys(weekOf).filter((k) => k >= today);
}

export const isSaturday = (key: string) => weekdayOfKey(key) === 6;
