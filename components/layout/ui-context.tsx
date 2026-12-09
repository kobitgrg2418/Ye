"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { EventDto, OccurrenceDto, PlanProposal, TaskDto } from "@/lib/types";
import type { TaskInput } from "@/lib/validators/task";
import type { EventInput } from "@/lib/validators/event";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { EventDialog } from "@/components/calendar/event-dialog";
import { QuickAddDialog } from "@/components/ai/quick-add";
import { PlanPreviewDialog } from "@/components/ai/plan-preview";
import { ChatPanel } from "@/components/ai/chat-panel";
import { CommandPalette } from "@/components/layout/command-palette";
import { Shortcuts } from "@/components/layout/shortcuts";
import { useAiHealth } from "@/lib/hooks";

interface UI {
  openTask: (o?: { task?: TaskDto; defaults?: Partial<TaskInput> }) => void;
  openEvent: (o?: { event?: OccurrenceDto | EventDto; defaults?: Partial<EventInput> }) => void;
  openQuickAdd: () => void;
  openChat: () => void;
  openPalette: () => void;
  showPlan: (p: PlanProposal) => void;
  /** True unless Ollama is reachable with the model installed. AI buttons disable themselves with a tooltip. */
  aiReady: boolean;
  aiReason: string;
}

const Ctx = createContext<UI | null>(null);

export function useUI(): UI {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUI must be used inside <UIProvider>");
  return v;
}

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [task, setTask] = useState<{ task?: TaskDto; defaults?: Partial<TaskInput> } | null>(null);
  const [event, setEvent] = useState<{ event?: OccurrenceDto | EventDto; defaults?: Partial<EventInput> } | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [chat, setChat] = useState(false);
  const [palette, setPalette] = useState(false);
  const [plan, setPlan] = useState<PlanProposal | null>(null);
  const health = useAiHealth();

  const aiReady = health.data?.status === "online";
  const aiReason =
    health.data?.status === "model_missing"
      ? `Model missing. Run: ${health.data.fix}`
      : health.isLoading
        ? "Checking Ollama…"
        : "Ollama is offline. Start it with `ollama serve`.";

  const openTask = useCallback((o?: { task?: TaskDto; defaults?: Partial<TaskInput> }) => setTask(o ?? {}), []);
  const openEvent = useCallback((o?: { event?: OccurrenceDto | EventDto; defaults?: Partial<EventInput> }) => setEvent(o ?? {}), []);

  const value = useMemo<UI>(
    () => ({
      openTask,
      openEvent,
      openQuickAdd: () => setQuickAdd(true),
      openChat: () => setChat(true),
      openPalette: () => setPalette(true),
      showPlan: setPlan,
      aiReady,
      aiReason,
    }),
    [openTask, openEvent, aiReady, aiReason],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <TaskDialog state={task} onClose={() => setTask(null)} />
      <EventDialog state={event} onClose={() => setEvent(null)} />
      <QuickAddDialog open={quickAdd} onOpenChange={setQuickAdd} />
      <PlanPreviewDialog proposal={plan} onClose={() => setPlan(null)} />
      <ChatPanel open={chat} onOpenChange={setChat} />
      <CommandPalette open={palette} onOpenChange={setPalette} />
      <Shortcuts />
    </Ctx.Provider>
  );
}
