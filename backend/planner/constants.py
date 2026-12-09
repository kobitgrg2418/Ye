EVENT_TYPES = ["class", "lab", "assignment_work", "exam", "internship_shift", "internship_task", "meeting", "personal", "break"]
TASK_TYPES = ["assignment", "exam_prep", "lab", "project", "internship_task", "learning", "personal"]
TASK_STATUSES = ["todo", "in_progress", "blocked", "done"]
ASSESSMENT_KINDS = ["assignment", "exam", "lab", "presentation", "project"]
RECURRENCE_TYPES = ["none", "daily", "weekly"]

# Events that cannot move. Flexible blocks (assignment_work, internship_task, break) are plannable.
FIXED_EVENT_TYPES = ["class", "lab", "exam", "internship_shift", "meeting", "personal"]


def event_type_for_task(task_type: str | None) -> str:
    if task_type == "internship_task":
        return "internship_task"
    if task_type in ("personal", "learning"):
        return "personal"
    return "assignment_work"


def is_work_task_type(task_type: str | None) -> bool:
    return task_type == "internship_task"
