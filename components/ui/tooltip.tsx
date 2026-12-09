"use client";

import * as T from "@radix-ui/react-tooltip";

export function Tip({ label, children, disabled }: { label: React.ReactNode; children: React.ReactNode; disabled?: boolean }) {
  if (disabled) return <>{children}</>;
  return (
    <T.Provider delayDuration={200}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content
            sideOffset={8}
            className="z-[80] max-w-xs rounded-field bg-ink px-3 py-2 text-[13px] leading-[18px] text-ink-fg shadow-[var(--shadow-float)]"
          >
            {label}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}
