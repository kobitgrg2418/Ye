"""Request schemas (friendly messages, identical to the Next.js form validators) and AI output JSON Schemas."""

from __future__ import annotations

from .constants import ASSESSMENT_KINDS, EVENT_TYPES, RECURRENCE_TYPES, TASK_STATUSES, TASK_TYPES
from .validation import MISSING, Validator, minutes, parse_iso

# ============================== task ==============================


def parse_task(data) -> dict:
    v = Validator(data)
    out = {
        "title": v.string("title", trim=True, min_len=1, min_msg="Give the task a title", max_len=160, max_msg="Keep the title under 160 characters"),
        "description": v.string("description", max_len=4000, max_msg="Description is limited to 4000 characters"),
        "type": v.enum("type", TASK_TYPES, "Choose a task type"),
        "courseId": v.string("courseId", nullable=True),
        "project": v.string("project", max_len=80, max_msg="Keep the project name short"),
        "startAt": v.iso("startAt", nullable=True),
        "dueAt": v.iso("dueAt", nullable=True),
        "estimatedHours": v.number("estimatedHours", minimum=0.25, maximum=40, bad="Enter the estimated hours", min_msg="Estimate at least 15 minutes (0.25 h)", max_msg="Estimates are capped at 40 hours. Break it down instead"),
        "priority": v.number("priority", integer=True, minimum=1, maximum=4, min_msg="Priority is 1 to 4", max_msg="Priority is 1 to 4"),
        "status": v.enum("status", TASK_STATUSES, "Choose a status"),
        "tags": [],
        "subtasks": [],
    }
    for i, item in enumerate(v.array("subtasks", max_items=20, max_msg="Up to 20 subtasks")):
        s = Validator(item, v.issues, v.path + ("subtasks", i))
        sid = s.string("id", default=None)
        out["subtasks"].append({
            "id": sid,
            "title": s.string("title", trim=True, min_len=1, min_msg="Describe the subtask", max_len=160, max_msg="Keep it under 160 characters"),
            "done": s.boolean("done"),
            "estimatedHours": s.number("estimatedHours", minimum=0, maximum=40, bad="Enter hours, like 0.5", min_msg="Hours can't be negative", max_msg="That's more than 40 hours"),
        })
    tags = v.array("tags", max_items=8, max_msg="Up to 8 tags")
    for i, t in enumerate(tags):
        if not isinstance(t, str) or not (1 <= len(t.strip()) <= 24):
            v.add("tags", "Tags are 1 to 24 characters", (i,))
        else:
            out["tags"].append(t.strip())
    if out["startAt"] and out["dueAt"] and parse_iso(out["dueAt"]) < parse_iso(out["startAt"]):
        v.add("dueAt", "The due date can't be before the start date")
    v.finish()
    return out


def parse_task_patch(data) -> dict:
    v = Validator(data)
    out: dict = {}
    if v.raw("status") is not MISSING:
        out["status"] = v.enum("status", TASK_STATUSES, "Choose a status")
    if v.raw("focusedHours") is not MISSING:
        out["focusedHours"] = v.number("focusedHours", minimum=0, maximum=1000)
    v.finish()
    return out


# ============================== event ==============================


def parse_event(data) -> dict:
    v = Validator(data)
    out = {
        "title": v.string("title", trim=True, min_len=1, min_msg="Give the event a title", max_len=120, max_msg="Keep the title under 120 characters"),
        "type": v.enum("type", EVENT_TYPES, "Choose an event type"),
        "startsAt": v.iso("startsAt"),
        "endsAt": v.iso("endsAt"),
        "location": v.string("location", max_len=120, max_msg="Keep the location short"),
        "notes": v.string("notes", max_len=2000, max_msg="Notes are limited to 2000 characters"),
        "courseId": v.string("courseId", nullable=True),
        "taskId": v.string("taskId", nullable=True),
    }
    r = v.child("recurrence")
    rec = {"type": r.enum("type", RECURRENCE_TYPES, "Invalid choice"), "days": [], "until": r.iso("until", nullable=True)}
    for i, d in enumerate(r.array("days")):
        if isinstance(d, bool) or not isinstance(d, int) or not 0 <= d <= 6:
            r.add("days", "Weekdays are 0 to 6", (i,))
        else:
            rec["days"].append(d)
    out["recurrence"] = rec

    if out["startsAt"] and out["endsAt"] and parse_iso(out["endsAt"]) <= parse_iso(out["startsAt"]):
        v.add("endsAt", "End time must be after the start time")
    if rec["type"] == "weekly" and not rec["days"] and r.ok_object and r.raw("days") is not MISSING:
        v.add("recurrence", "Pick at least one weekday", ("days",))
    if rec["type"] not in ("none", None) and rec["until"] and out["startsAt"] and parse_iso(rec["until"]) <= parse_iso(out["startsAt"]):
        v.add("recurrence", "The end date must be after the first occurrence", ("until",))
    v.finish()
    return out


def parse_event_move(data) -> dict:
    v = Validator(data)
    out = {"startsAt": v.iso("startsAt"), "endsAt": v.iso("endsAt")}
    if out["startsAt"] and out["endsAt"] and parse_iso(out["endsAt"]) <= parse_iso(out["startsAt"]):
        v.add("endsAt", "End time must be after the start time")
    v.finish()
    return out


# ============================== courses ==============================


def parse_course(data) -> dict:
    v = Validator(data)
    out = {
        "name": v.string("name", trim=True, min_len=2, min_msg="Enter the module name", max_len=120, max_msg="Keep the name under 120 characters"),
        "code": v.string("code", trim=True, max_len=20, max_msg="Codes are short, like CS6101"),
        "lecturer": v.string("lecturer", trim=True, max_len=80, max_msg="Keep the name short"),
        "slots": [],
    }
    for i, item in enumerate(v.array("slots", max_items=10, max_msg="Up to 10 weekly slots")):
        s = Validator(item, v.issues, v.path + ("slots", i))
        slot = {
            "weekday": s.number("weekday", integer=True, minimum=0, maximum=6),
            "start": s.hhmm("start"),
            "end": s.hhmm("end"),
            "kind": s.enum("kind", ["class", "lab"]),
            "room": s.string("room", max_len=60, max_msg="Keep the room short"),
        }
        if slot["start"] and slot["end"] and slot["end"] <= slot["start"]:
            s.add("end", "End must be after the start")
        out["slots"].append(slot)
    v.finish()
    return out


def parse_assessment(data) -> dict:
    v = Validator(data)
    out = {
        "courseId": v.string("courseId", min_len=1, min_msg="Choose a module"),
        "title": v.string("title", trim=True, min_len=1, min_msg="Give the assessment a title", max_len=120, max_msg="Keep the title under 120 characters"),
        "kind": v.enum("kind", ASSESSMENT_KINDS, "Choose a kind"),
        "weight": v.number("weight", minimum=0, maximum=100, bad="Enter the weight as a percentage", min_msg="Weight can't be negative", max_msg="Weight can't be above 100%"),
        "dueAt": v.iso("dueAt"),
        "score": v.number("score", minimum=0, maximum=100, nullable=True),
        "done": v.boolean("done"),
    }
    v.finish()
    return out


# ============================== work logs, settings, misc ==============================


def parse_worklog(data) -> dict:
    v = Validator(data)
    out = {
        "date": v.date_key("date"),
        "summary": v.string("summary", trim=True, min_len=3, min_msg="Write a line about what you did", max_len=2000, max_msg="Keep it under 2000 characters"),
        "blockers": v.string("blockers", max_len=1000, max_msg="Keep blockers under 1000 characters"),
        "hours": v.number("hours", minimum=0, maximum=16, bad="Enter the hours worked", min_msg="Hours can't be negative", max_msg="That's more than 16 hours"),
    }
    v.finish()
    return out


def parse_settings(data) -> dict:
    v = Validator(data)
    out = {
        "userName": v.string("userName", trim=True, min_len=1, min_msg="Enter your name", max_len=40),
        "workStart": v.hhmm("workStart"),
        "workEnd": v.hhmm("workEnd"),
        "breakMinutes": v.number("breakMinutes", integer=True, minimum=5, maximum=30, bad="Enter minutes", int_msg="Whole minutes only", min_msg="At least 5 minutes", max_msg="At most 30 minutes"),
        "breakEveryMinutes": v.number("breakEveryMinutes", integer=True, minimum=30, maximum=180, bad="Enter minutes", int_msg="Whole minutes only", min_msg="At least 30 minutes", max_msg="At most 180 minutes"),
        "model": v.string("model", trim=True, min_len=1, min_msg="Enter an Ollama model name, e.g. llama3.1:8b", max_len=80),
        "timezone": v.string("timezone", trim=True, min_len=1, max_len=60),
        "company": v.string("company", max_len=80),
        "weeklyLearningGoal": v.string("weeklyLearningGoal", max_len=400, max_msg="Keep the goal under 400 characters"),
    }
    if out["workStart"] and out["workEnd"]:
        if minutes(out["workEnd"]) <= minutes(out["workStart"]):
            v.add("workEnd", "Your day must end after it starts")
        elif minutes(out["workEnd"]) - minutes(out["workStart"]) < 240:
            v.add("workEnd", "Give yourself a window of at least 4 hours")
    v.finish()
    return out


def parse_subtask_toggle(data) -> bool:
    v = Validator(data)
    done = v.boolean("done")
    v.finish()
    return bool(done)


# ============================== AI request bodies ==============================


def _optional_date(data, key) -> str | None:
    v = Validator(data)
    out = v.date_key(key) if v.raw(key) is not MISSING else None
    v.finish()
    return out


def parse_plan_day_request(data) -> str | None:
    return _optional_date(data, "date")


def parse_plan_week_request(data) -> str | None:
    return _optional_date(data, "weekOf")


def parse_replan_request(data) -> str | None:
    return _optional_date(data, "date")


def parse_review_request(data) -> str | None:
    return _optional_date(data, "weekOf")


def parse_text_request(data) -> str:
    v = Validator(data)
    text = v.string("text", trim=True, min_len=3, min_msg="Say a little more, like “submit report Friday 5pm, 4 hours”", max_len=300, max_msg="Keep it under 300 characters")
    v.finish()
    return text


def parse_breakdown_request(data) -> str:
    v = Validator(data)
    tid = v.string("taskId", min_len=1)
    v.finish()
    return tid


def parse_chat_request(data) -> list[dict]:
    v = Validator(data)
    msgs = []
    items = v.array("messages")
    if not 1 <= len(items) <= 30:
        v.add("messages", "Send between 1 and 30 messages")
    for i, item in enumerate(items):
        m = Validator(item, v.issues, v.path + ("messages", i))
        msgs.append({"role": m.enum("role", ["user", "assistant"]), "content": m.string("content", min_len=1, max_len=4000)})
    v.finish()
    return msgs


def parse_accept_plan(data) -> dict:
    v = Validator(data)
    out = {
        "kind": v.enum("kind", ["day", "week", "replan"]),
        "summary": v.string("summary", max_len=1000),
        "blocks": [],
    }
    items = v.array("blocks")
    if not 1 <= len(items) <= 200:
        v.add("blocks", "Send between 1 and 200 blocks")
    for i, item in enumerate(items):
        b = Validator(item, v.issues, v.path + ("blocks", i))
        out["blocks"].append({
            "id": b.string("id"),
            "taskId": b.string("taskId", nullable=True),
            "title": b.string("title"),
            "start": b.iso("start"),
            "end": b.iso("end"),
            "kind": b.enum("kind", ["focus", "review", "break"]),
            "reason": b.string("reason"),
        })
    v.finish()
    return out


# ============================== AI output JSON Schemas (sent to Ollama as `format`) ==============================

DATE_RE = r"^\d{4}-\d{2}-\d{2}$"
TIME_RE = r"^([01]\d|2[0-3]):[0-5]\d$"


def _obj(**props) -> dict:
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def _arr(item: dict, min_items: int | None = None, max_items: int | None = None) -> dict:
    s: dict = {"type": "array", "items": item}
    if min_items is not None:
        s["minItems"] = min_items
    if max_items is not None:
        s["maxItems"] = max_items
    return s


def _null(s: dict) -> dict:
    return {"anyOf": [s, {"type": "null"}]}


STR = {"type": "string"}
NUM = {"type": "number"}
DATE = {"type": "string", "pattern": DATE_RE}
TIME = {"type": "string", "pattern": TIME_RE}

AI_BLOCK = _obj(taskId=_null(STR), title=STR, date=DATE, start=TIME, end=TIME, kind={"type": "string", "enum": ["focus", "review"]}, reason=STR)
AI_UNSCHEDULED = _obj(taskId=_null(STR), title=STR, reason=STR)

AI_PLAN = _obj(summary=STR, blocks=_arr(AI_BLOCK), unscheduled=_arr(AI_UNSCHEDULED))
AI_REPLAN = _obj(summary=STR, blocks=_arr(AI_BLOCK), unscheduled=_arr(AI_UNSCHEDULED), changes=_arr(STR))

AI_PARSED = _obj(
    kind={"type": "string", "enum": ["task", "event"]},
    title=STR,
    taskType=_null({"type": "string", "enum": TASK_TYPES}),
    eventType=_null({"type": "string", "enum": EVENT_TYPES}),
    date=_null(DATE),
    time=_null(TIME),
    endTime=_null(TIME),
    estimatedHours=_null(NUM),
    priority=_null({"type": "integer", "minimum": 1, "maximum": 4}),
    courseCode=_null(STR),
    notes=STR,
)

AI_BREAKDOWN = _obj(subtasks=_arr(_obj(title=STR, estimatedHours=NUM), 4, 8))
AI_BRIEFING = _obj(briefing=STR, priorities=_arr(_obj(taskId=_null(STR), title=STR, why=STR), None, 3))
AI_REVIEW = _obj(headline=STR, wins=_arr(STR, None, 5), slipped=_arr(STR, None, 5), suggestions=_arr(STR, 3, 3))
