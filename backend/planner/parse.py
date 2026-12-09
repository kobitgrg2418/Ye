from __future__ import annotations

from .timeutil import iso, ms, today_key, zoned_to_utc


def _clamp(n: float, lo: float, hi: float) -> float:
    return min(hi, max(lo, n))


def prefill_from_parsed(p: dict, courses: list[dict], today: str | None = None) -> dict:
    """Deterministically map the model's parse into form defaults. The user edits and confirms before saving."""
    today = today or today_key()
    code = (p.get("courseCode") or "").lower()
    course = next((c for c in courses if code and c["code"].lower() == code), None)

    if p["kind"] == "event":
        date = p.get("date") or today
        t = p.get("time") or "09:00"
        start = zoned_to_utc(date, t)
        end_time = p.get("endTime")
        end = zoned_to_utc(date, end_time) if end_time and end_time > t else None
        end_iso = iso(end) if end else iso(ms(start) + 3_600_000)
        return {
            "kind": "event",
            "event": {
                "title": p["title"], "type": p.get("eventType") or "meeting", "startsAt": iso(start), "endsAt": end_iso,
                "location": "", "notes": p["notes"], "courseId": course["id"] if course else None, "taskId": None,
                "recurrence": {"type": "none", "days": [], "until": None},
            },
        }
    hours = _clamp(p["estimatedHours"] if p.get("estimatedHours") is not None else 1, 0.25, 40)
    return {
        "kind": "task",
        "task": {
            "title": p["title"], "description": p["notes"], "type": p.get("taskType") or "assignment",
            "courseId": course["id"] if course else None, "project": "", "startAt": None,
            "dueAt": iso(zoned_to_utc(p["date"], p.get("time") or "23:59")) if p.get("date") else None,
            "estimatedHours": int(hours) if float(hours).is_integer() else hours,
            "priority": p.get("priority") or 3, "status": "todo", "subtasks": [], "tags": [],
        },
    }
