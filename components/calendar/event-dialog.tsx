"use client";

import { Modal, useModalClose } from "@/components/ui/modal";
import type { EventDto, OccurrenceDto } from "@/lib/types";
import type { EventInput } from "@/lib/validators/event";
import { EventForm } from "./event-form";

type State = { event?: OccurrenceDto | EventDto; defaults?: Partial<EventInput> } | null;

function Body({ state }: { state: NonNullable<State> }) {
  const close = useModalClose();
  return <EventForm event={state.event} defaults={state.defaults} onDone={close} />;
}

export function EventDialog({ state, onClose }: { state: State; onClose: () => void }) {
  return (
    <Modal open={!!state} onOpenChange={(o) => !o && onClose()} title={state?.event ? "Edit event" : "New event"} size="md">
      {state && <Body key={state.event?.id ?? "new"} state={state} />}
    </Modal>
  );
}
