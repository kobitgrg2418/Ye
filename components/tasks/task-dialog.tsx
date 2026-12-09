"use client";

import { Modal, useModalClose } from "@/components/ui/modal";
import type { TaskDto } from "@/lib/types";
import type { TaskInput } from "@/lib/validators/task";
import { TaskForm } from "./task-form";

type State = { task?: TaskDto; defaults?: Partial<TaskInput> } | null;

function Body({ state, onClose }: { state: NonNullable<State>; onClose: () => void }) {
  const close = useModalClose();
  void onClose;
  return <TaskForm task={state.task} defaults={state.defaults} onDone={close} />;
}

export function TaskDialog({ state, onClose }: { state: State; onClose: () => void }) {
  return (
    <Modal
      open={!!state}
      onOpenChange={(o) => !o && onClose()}
      title={state?.task ? "Edit task" : "New task"}
      description={state?.task ? undefined : "Add an assignment, ticket or personal item."}
      size="md"
    >
      {state && <Body key={state.task?.id ?? "new"} state={state} onClose={onClose} />}
    </Modal>
  );
}
