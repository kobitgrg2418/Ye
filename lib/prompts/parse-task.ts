import { EVENT_TYPES, TASK_TYPES } from "../constants";
import { formatLocal } from "../time";
import { JSON_ONLY } from "./shared";

export const parseTaskSystem = `You turn one natural-language note into a structured task or calendar event for a student who is also an intern. ${JSON_ONLY}
- kind is "event" only when the note gives a specific time slot to attend something (class, meeting, lab, exam). Otherwise it is a "task".
- For a task set taskType from: ${TASK_TYPES.join(", ")}. eventType must be null.
- For an event set eventType from: ${EVENT_TYPES.join(", ")}. taskType must be null.
- Resolve relative dates ("tomorrow", "next Sunday", "Friday") from the current date given. The week runs Sunday to Friday.
- date is yyyy-MM-dd, time and endTime are 24-hour HH:mm (local). For a task, date/time mean the deadline. Use null when unknown.
- estimatedHours is a number or null. priority is 1 (urgent) to 4 (low) or null. courseCode only if the note names a module.
- title is short and clean. notes holds anything left over.`;

export const parseTaskUser = (text: string, tz: string) =>
  `Current date and time: ${formatLocal(new Date(), "EEEE yyyy-MM-dd HH:mm")} (${tz}).\nNote: ${text}`;
