"use client";

import { useState } from "react";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } } }),
  );
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="ye-theme" disableTransitionOnChange>
      <QueryClientProvider client={client}>
        <MotionConfig reducedMotion="user">
          {children}
          <Toaster position="bottom-center" toastOptions={{ className: "!rounded-pill !border-0 !bg-ink !text-ink-fg !shadow-[var(--shadow-float)]" }} />
        </MotionConfig>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
