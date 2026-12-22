import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ImportView } from "@/components/import/import-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

const result = (over = {}) => ({ kind: "tasks", dryRun: true, imported: false, blocked: false, total: 3, valid: 2, created: 2, updated: 0, skipped: 0, failed: 1, errorCount: 1, errors: [{ row: 3, field: "title", message: "Give the task a title" }], skippedRows: [], preview: ["A", "B"], ...over });

function setup() {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    return new Response(JSON.stringify(body.dryRun ? result() : result({ dryRun: false, imported: true })), { status: 200 });
  }));
  render(<QueryClientProvider client={new QueryClient()}><ImportView /></QueryClientProvider>);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("ImportView", () => {
  it("previews first, shows row errors, then imports", async () => {
    const calls = setup();
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/title,due,hours/), { target: { value: "title\nA\nB\n\n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText("Give the task a title")).toBeTruthy();
    expect(calls[0]).toMatchObject({ url: "/api/import/tasks", body: { format: "csv", dryRun: true, onlyIfAllValid: false } });
    fireEvent.click(screen.getByRole("button", { name: "Import 2 tasks" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].body.dryRun).toBe(false);
    expect(await screen.findByText(/saved to the database/)).toBeTruthy();
  });

  it("switches kind, detects JSON and sends strict mode", async () => {
    const calls = setup();
    fireEvent.click(screen.getByRole("tab", { name: "Courses" }));
    fireEvent.click(screen.getByLabelText(/Only import if every row is valid/));
    fireEvent.change(screen.getByPlaceholderText(/title,due,hours/), { target: { value: '[{"name":"X"}]' } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ url: "/api/import/courses", body: { format: "json", onlyIfAllValid: true } });
  });
});
