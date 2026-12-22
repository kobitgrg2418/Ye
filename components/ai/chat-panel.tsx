"use client";

import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Square, X } from "lucide-react";
import { ApiError } from "@/lib/api/client";
import { spring } from "@/lib/motion";
import type { ApiErrorBody } from "@/lib/validators/common";
import { useUI } from "@/components/layout/ui-context";
import { cn } from "@/lib/utils";

interface Msg {
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

const SUGGESTIONS = ["What should I do tonight?", "Am I free Thursday afternoon?", "What is due this week?"];

export function ChatPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const ui = useUI();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;
    const history: Msg[] = [...messages.filter((m) => !m.error), { role: "user", content }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setDraft("");
    setStreaming(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content: c }) => ({ role, content: c })) }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
        throw new ApiError(body?.error.message ?? "The assistant isn't available.", res.status, body?.error.code ?? "unknown");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: x.content + chunk } : x)));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { role: "assistant", content: (err as Error).message, error: true } : x)));
      }
    } finally {
      setStreaming(false);
      abort.current = null;
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-50 bg-black/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount>
              <motion.aside
                initial={{ x: "105%" }}
                animate={{ x: 0 }}
                exit={{ x: "105%" }}
                transition={spring}
                className="fixed bottom-3 right-3 top-3 z-50 flex w-[min(440px,calc(100vw-24px))] flex-col overflow-hidden rounded-card bg-muted shadow-[var(--shadow-float)] outline-none"
              >
                <header className="flex items-start justify-between p-6 pb-3">
                  <div>
                    <Dialog.Title className="t-title">Ask ye</Dialog.Title>
                    <Dialog.Description className="t-callout mt-1">I can read your tasks and calendar. I can&apos;t change them.</Dialog.Description>
                  </div>
                  <Dialog.Close aria-label="Close" className="grid size-9 place-items-center rounded-pill text-fg-muted hover:bg-surface hover:text-fg">
                    <X className="size-[18px]" strokeWidth={1.5} />
                  </Dialog.Close>
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto px-6 py-2" aria-live="polite">
                  {messages.length === 0 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} disabled={!ui.aiReady} onClick={() => send(s)} className="rounded-pill bg-surface px-3.5 py-2 text-[13px] font-medium transition-opacity hover:opacity-80 disabled:opacity-40">
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                  {messages.map((m, i) => (
                    <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[88%] whitespace-pre-wrap rounded-card px-4 py-2.5 text-[14px] leading-[20px]",
                          m.role === "user" ? "bg-accent text-accent-ink" : m.error ? "bg-bad-bg text-bad-fg" : "bg-surface",
                        )}
                      >
                        {m.content || <span className="text-fg-faint">Thinking…</span>}
                      </div>
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(draft);
                  }}
                  className="p-4 pt-2"
                >
                  {!ui.aiReady && <p className="mb-2 px-2 text-[12px] text-bad-fg">{ui.aiReason}</p>}
                  <div className="flex items-center gap-2 rounded-pill bg-surface p-1.5 pl-4">
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      aria-label="Message ye"
                      placeholder="Message ye"
                      disabled={!ui.aiReady}
                      className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-faint"
                    />
                    {streaming ? (
                      <button type="button" aria-label="Stop" onClick={() => abort.current?.abort()} className="grid size-9 place-items-center rounded-full bg-ink text-ink-fg">
                        <Square className="size-3.5 fill-current" />
                      </button>
                    ) : (
                      <button type="submit" aria-label="Send" disabled={!draft.trim() || !ui.aiReady} className="grid size-9 place-items-center rounded-full bg-accent text-accent-ink disabled:opacity-40">
                        <ArrowUp className="size-4" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                </form>
              </motion.aside>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
