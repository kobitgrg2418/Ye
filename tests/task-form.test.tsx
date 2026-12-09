import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, api: (...a: unknown[]) => api(...a) };
});
vi.mock("@/lib/hooks", () => ({
  useCourses: () => ({ data: [{ id: "c1", code: "CS6101", name: "Web", lecturer: "", slots: [], assessments: [] }] }),
  useInvalidateData: () => vi.fn(),
}));
vi.mock("@/components/layout/ui-context", () => ({ useUI: () => ({ aiReady: false, aiReason: "Ollama is offline." }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

import { TaskForm } from "@/components/tasks/task-form";

beforeEach(() => api.mockReset());

describe("TaskForm", () => {
  it("shows friendly inline errors and does not submit an invalid form", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<TaskForm onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Add task" }));
    const err = await screen.findByText("Give the task a title");
    expect(err).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-describedby", err.id);
    expect(api).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("validates cross-field and range rules", async () => {
    const user = userEvent.setup();
    render(<TaskForm onDone={vi.fn()} />);
    await user.type(screen.getByLabelText("Title"), "Report");
    const hours = screen.getByLabelText("Estimated hours");
    await user.clear(hours);
    await user.type(hours, "0.1");
    await user.click(screen.getByRole("button", { name: "Add task" }));
    expect(await screen.findByText("Estimate at least 15 minutes (0.25 h)")).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
  });

  it("submits a valid task once and closes", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    api.mockResolvedValue({ id: "t1" });
    render(<TaskForm onDone={onDone} />);
    await user.type(screen.getByLabelText("Title"), "Networking report");
    const hours = screen.getByLabelText("Estimated hours");
    await user.clear(hours);
    await user.type(hours, "4");
    await user.click(screen.getByRole("button", { name: "Add task" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(api).toHaveBeenCalledTimes(1);
    const [url, init] = api.mock.calls[0];
    expect(url).toBe("/api/tasks");
    expect(init.method).toBe("POST");
    expect(init.body).toMatchObject({ title: "Networking report", estimatedHours: 4, priority: 3, status: "todo", subtasks: [] });
  });

  it("lets you add and remove subtasks, and validates them", async () => {
    const user = userEvent.setup();
    render(<TaskForm onDone={vi.fn()} />);
    await user.type(screen.getByLabelText("Title"), "Report");
    await user.click(screen.getByRole("button", { name: /Add subtask/ }));
    expect(screen.getByLabelText("Subtask 1 title")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add task" }));
    expect(await screen.findByText("Describe the subtask")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove subtask" }));
    await waitFor(() => expect(screen.queryByLabelText("Subtask 1 title")).not.toBeInTheDocument());
  });
});
