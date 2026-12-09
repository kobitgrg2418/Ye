"use client";

import { useEffect } from "react";
import { useUI } from "./ui-context";

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** N new task, C chat, / search, Ctrl/Cmd+K palette. */
export function Shortcuts() {
  const ui = useUI();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.openPalette();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        ui.openTask();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        ui.openChat();
      } else if (e.key === "/") {
        e.preventDefault();
        const search = document.getElementById("global-search") as HTMLInputElement | null;
        if (search) search.focus();
        else ui.openPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ui]);
  return null;
}
