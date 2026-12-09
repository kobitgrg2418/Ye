"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const ModalCtx = createContext<{ setDirty: (d: boolean) => void; close: () => void }>({ setDirty: () => {}, close: () => {} });

/** Forms report their dirty state; closing a dirty modal asks first. */
export function useModalDirty(isDirty: boolean) {
  const { setDirty } = useContext(ModalCtx);
  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);
}

export const useModalClose = () => useContext(ModalCtx).close;

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const dirty = useRef(false);
  const [, force] = useState(0);
  const setDirty = useCallback((d: boolean) => {
    dirty.current = d;
    force((n) => n + 1);
  }, []);

  const request = useCallback(
    (next: boolean) => {
      if (!next && dirty.current && !window.confirm("Discard your unsaved changes?")) return;
      if (!next) dirty.current = false;
      onOpenChange(next);
    },
    [onOpenChange],
  );

  return (
    <Dialog.Root open={open} onOpenChange={request}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease }}
              />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
              <Dialog.Content asChild forceMount aria-describedby={description ? undefined : undefined}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, y: 4 }}
                  transition={{ duration: duration.base, ease }}
                  className={cn(
                    "pointer-events-auto flex max-h-[92dvh] w-full flex-col overflow-hidden bg-surface shadow-[var(--shadow-float)] outline-none",
                    "rounded-t-card sm:rounded-card",
                    size === "sm" && "sm:max-w-md",
                    size === "md" && "sm:max-w-xl",
                    size === "lg" && "sm:max-w-3xl",
                  )}
                >
                  <ModalCtx.Provider value={{ setDirty, close: () => request(false) }}>
                    <header className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
                      <div>
                        <Dialog.Title className="t-title">{title}</Dialog.Title>
                        {description ? (
                          <Dialog.Description className="t-callout mt-1">{description}</Dialog.Description>
                        ) : (
                          <Dialog.Description className="sr-only">{title}</Dialog.Description>
                        )}
                      </div>
                      <Dialog.Close className="grid size-9 place-items-center rounded-pill text-fg-muted transition-colors hover:bg-muted hover:text-fg" aria-label="Close">
                        <X className="size-[18px]" strokeWidth={1.5} />
                      </Dialog.Close>
                    </header>
                    <div className="overflow-y-auto px-6 pb-6 pt-2">{children}</div>
                  </ModalCtx.Provider>
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
