"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto mt-24 max-w-lg card p-8 text-center">
      <h1 className="t-title">The backend isn&apos;t answering</h1>
      <p className="t-body mt-2 text-fg-muted">{error.message || "Something went wrong while loading this page."}</p>
      <p className="t-caption mt-3 text-fg-faint">The Django API runs on port 8000. Start everything with npm run dev.</p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
