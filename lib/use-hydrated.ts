"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** false during server render and the first client render, true afterwards. Avoids hydration mismatches. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
