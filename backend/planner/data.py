"""CRUD services. Return plain dicts with the same camelCase shapes the Next.js UI already consumes."""

from __future__ import annotations

from datetime import datetime

from django.conf import settings as dj
from django.db import transaction

from .errors import NotFoundError, RuleError
from .models import Assessment, Course, Event, Settings, Subtask, Task, WorkLog
from .recurrence import expand_events
from .timeutil import (
    UTC,
    add_days_key,
    end_of_day_utc,
    iso,
    local_date_key,
    local_time,
    ms,
    parse_instant,
    today_key,
    weekday_of_key,
    zoned_to_utc,
)

# ---------------------------------------------------------------- settings


def get_settings() -> dict:
    row, _ = Settings.objects.get_or_create(id="1", defaults={"model": dj.OLLAMA_MODEL})
    return {
        "userName": row.user_name,
        "workStart": row.work_start,
        "workEnd": row.work_end,
        "breakMinutes": row.break_minutes,
        "breakEveryMinutes": row.break_every_minutes,
        "model": row.model or dj.OLLAMA_MODEL,
        "timezone": row.timezone,
        "company": row.company,
        "weeklyLearningGoal": row.weekly_learning_goal,
    }


def save_settings(i: dict) -> dict:
    get_settings()
    Settings.objects.filter(id="1").update(
        user_name=i["userName"], work_start=i["workStart"], work_end=i["workEnd"], break_minutes=i["breakMinutes"],
        break_every_minutes=i["breakEveryMinutes"], model=i["model"], timezone=i["timezone"], company=i["company"],
        weekly_learning_goal=i["weeklyLearningGoal"],
    )
    return get_settings()


# ---------------------------------------------------------------- tasks


def _dt(value: str | None) -> datetime | None:
    return parse_instant(value) if value else None


def map_task(t: Task, subs: list[Subtask]) -> dict:
    c = t.course
    return {
        "id": t.id, "title": t.title, "description": t.description, "type": t.type,
        "courseId": t.course_id, "courseName": c.name if c else None, "courseCode": c.code if c else None,
        "project": t.project, "startAt": iso(t.start_at), "dueAt": iso(t.due_at),
        "estimatedHours": t.estimated_hours, "focusedHours": t.focused_hours, "priority": t.priority,
        "status": t.status, "tags": t.tags, "completedAt": iso(t.completed_at),
        "subtasks": [
            {"id": s.id, "taskId": s.task_id, "title": s.title, "done": s.done, "estimatedHours": s.estimated_hours, "position": s.position}
            for s in sorted(subs, key=lambda s: s.position)
        ],
        "createdAt": iso(t.created_at), "updatedAt": iso(t.updated_at),
    }


def list_tasks(*, course_id=None, type=None, status=None, due_from=None, due_to=None, q=None, open=False) -> list[dict]:
    qs = Task.objects.select_related("course").prefetch_related("subtasks")
    if course_id:
        qs = qs.filter(course_id=course_id)
    if type:
        qs = qs.filter(type=type)
    if status:
        qs = qs.filter(status=status)
    if open:
        qs = qs.exclude(status="done")
    for value, op in ((due_from, "due_at__gte"), (due_to, "due_at__lte")):
        if value:
            try:
                qs = qs.filter(**{op: parse_instant(value)})
            except ValueError:
                pass
    rows = list(qs)
    needle = (q or "").strip().lower()
    if needle:
        def hay(t: Task) -> str:
            c = t.course
            return " ".join([t.title, t.description, t.project, c.name if c else "", c.code if c else "", *t.tags]).lower()
        rows = [t for t in rows if needle in hay(t)]
    mapped = [map_task(t, list(t.subtasks.all())) for t in rows]

    def sort_key(t: dict):
        # tasks with a due date first (soonest first), then by priority
        return (t["dueAt"] is None, t["dueAt"] or "", t["priority"])

    return sorted(mapped, key=sort_key)


def get_task(task_id: str) -> dict:
    try:
        t = Task.objects.select_related("course").prefetch_related("subtasks").get(id=task_id)
    except Task.DoesNotExist:
        raise NotFoundError("Task not found")
    return map_task(t, list(t.subtasks.all()))


@transaction.atomic
def save_task(i: dict, task_id: str | None = None) -> dict:
    existing = None
    if task_id:
        existing = Task.objects.filter(id=task_id).first()
        if not existing:
            raise NotFoundError("Task not found")
    values = {
        "title": i["title"], "description": i["description"], "type": i["type"], "course_id": i["courseId"],
        "project": i["project"], "start_at": _dt(i["startAt"]), "due_at": _dt(i["dueAt"]),
        "estimated_hours": i["estimatedHours"], "priority": i["priority"], "status": i["status"], "tags": i["tags"],
        "completed_at": (existing.completed_at if existing and existing.completed_at else datetime.now(UTC)) if i["status"] == "done" else None,
    }
    if existing:
        for k, v in values.items():
            setattr(existing, k, v)
        existing.save()
        task = existing
    else:
        task = Task.objects.create(**values)

    keep = [s["id"] for s in i["subtasks"] if s.get("id")]
    task.subtasks.exclude(id__in=keep).delete()
    for position, s in enumerate(i["subtasks"]):
        fields = {"title": s["title"], "done": s["done"], "estimated_hours": s["estimatedHours"], "position": position}
        if s.get("id") and task.subtasks.filter(id=s["id"]).exists():
            task.subtasks.filter(id=s["id"]).update(**fields)
        else:
            Subtask.objects.create(task=task, **fields)
    return get_task(task.id)


def patch_task(task_id: str, patch: dict) -> dict:
    t = Task.objects.filter(id=task_id).first()
    if not t:
        raise NotFoundError("Task not found")
    if "status" in patch:
        t.status = patch["status"]
        t.completed_at = (t.completed_at or datetime.now(UTC)) if patch["status"] == "done" else None
    if "focusedHours" in patch:
        t.focused_hours = patch["focusedHours"]
    t.save()
    return get_task(task_id)


def toggle_subtask(subtask_id: str, done: bool) -> None:
    Subtask.objects.filter(id=subtask_id).update(done=done)


@transaction.atomic
def delete_task(task_id: str) -> None:
    Event.objects.filter(task_id=task_id).delete()
    Task.objects.filter(id=task_id).delete()


# ---------------------------------------------------------------- events


def map_event(e: Event) -> dict:
    return {
        "id": e.id, "title": e.title, "type": e.type, "startsAt": iso(e.starts_at), "endsAt": iso(e.ends_at),
        "location": e.location, "notes": e.notes, "courseId": e.course_id, "taskId": e.task_id,
        "recurrenceType": e.recurrence_type, "recurrenceDays": e.recurrence_days, "recurrenceUntil": iso(e.recurrence_until),
        "source": e.source, "planId": e.plan_id,
    }


def load_occurrences(from_iso: str, to_iso: str) -> list[dict]:
    frm, to = ms(from_iso), ms(to_iso)
    relevant = []
    for e in map(map_event, Event.objects.all()):
        start, end = ms(e["startsAt"]), ms(e["endsAt"])
        if e["recurrenceType"] == "none":
            if start < to and end > frm:
                relevant.append(e)
        elif start < to and (not e["recurrenceUntil"] or ms(e["recurrenceUntil"]) > frm):
            relevant.append(e)
    return expand_events(relevant, from_iso, to_iso)


def _event_values(i: dict) -> dict:
    rec = i["recurrence"]
    weekly = rec["type"] == "weekly"
    return {
        "title": i["title"], "type": i["type"], "starts_at": parse_instant(i["startsAt"]), "ends_at": parse_instant(i["endsAt"]),
        "location": i["location"], "notes": i["notes"], "course_id": i["courseId"], "task_id": i["taskId"],
        "recurrence_type": rec["type"], "recurrence_days": sorted(set(rec["days"])) if weekly else [],
        "recurrence_until": None if rec["type"] == "none" else _dt(rec["until"]),
    }


def save_event(i: dict, event_id: str | None = None) -> dict:
    if event_id:
        e = Event.objects.filter(id=event_id).first()
        if not e:
            raise NotFoundError("Event not found")
        for k, v in _event_values(i).items():
            setattr(e, k, v)
        e.save()
        return map_event(e)
    return map_event(Event.objects.create(**_event_values(i)))


def move_event(event_id: str, starts_at: str, ends_at: str) -> dict:
    """Drag/resize. Recurring events only change their time of day (the whole series follows)."""
    e = Event.objects.filter(id=event_id).first()
    if not e:
        raise NotFoundError("Event not found")
    if e.recurrence_type == "none":
        e.starts_at, e.ends_at = parse_instant(starts_at), parse_instant(ends_at)
    else:
        start = zoned_to_utc(local_date_key(e.starts_at), local_time(starts_at))
        e.starts_at = start
        e.ends_at = parse_instant(ms(start) + (ms(ends_at) - ms(starts_at)))
    e.save()
    return map_event(e)


def delete_event(event_id: str) -> None:
    Event.objects.filter(id=event_id).delete()


# ---------------------------------------------------------------- courses & assessments


def map_assessment(a: Assessment) -> dict:
    return {"id": a.id, "courseId": a.course_id, "title": a.title, "kind": a.kind, "weight": a.weight, "dueAt": iso(a.due_at), "score": a.score, "done": a.done}


def list_courses() -> list[dict]:
    courses = list(Course.objects.prefetch_related("assessments").order_by("name"))
    weekly = list(Event.objects.filter(recurrence_type="weekly", type__in=["class", "lab"]))
    out = []
    for c in courses:
        slots = [
            {
                "eventId": e.id, "weekday": (e.recurrence_days or [0])[0], "start": local_time(e.starts_at),
                "end": local_time(e.ends_at), "kind": e.type, "room": e.location,
            }
            for e in weekly if e.course_id == c.id
        ]
        out.append({
            "id": c.id, "name": c.name, "code": c.code, "lecturer": c.lecturer,
            "slots": sorted(slots, key=lambda s: (s["weekday"], s["start"])),
            "assessments": [map_assessment(a) for a in sorted(c.assessments.all(), key=lambda a: a.due_at)],
        })
    return out


@transaction.atomic
def save_course(i: dict, course_id: str | None = None) -> dict:
    if course_id:
        c = Course.objects.filter(id=course_id).first()
        if not c:
            raise NotFoundError("Module not found")
        c.name, c.code, c.lecturer = i["name"], i["code"], i["lecturer"]
        c.save()
        Event.objects.filter(course_id=c.id, recurrence_type="weekly", type__in=["class", "lab"]).delete()
    else:
        c = Course.objects.create(name=i["name"], code=i["code"], lecturer=i["lecturer"])

    today = today_key()
    sunday = add_days_key(today, -weekday_of_key(today))
    for s in i["slots"]:
        day = add_days_key(sunday, s["weekday"])
        Event.objects.create(
            title=f"{i['code'] or i['name']} {'lab' if s['kind'] == 'lab' else 'class'}", type=s["kind"],
            starts_at=zoned_to_utc(day, s["start"]), ends_at=zoned_to_utc(day, s["end"]), location=s["room"],
            course=c, recurrence_type="weekly", recurrence_days=[s["weekday"]],
            recurrence_until=end_of_day_utc(add_days_key(today, 150)),
        )
    return next(x for x in list_courses() if x["id"] == c.id)


@transaction.atomic
def delete_course(course_id: str) -> None:
    Event.objects.filter(course_id=course_id).delete()
    Course.objects.filter(id=course_id).delete()


def _assert_weights(i: dict, ignore_id: str | None) -> None:
    others = Assessment.objects.filter(course_id=i["courseId"]).exclude(id=ignore_id or "")
    total = sum(a.weight for a in others) + i["weight"]
    if total > 100.0001:
        raise RuleError(f"Weights for this module would add up to {total:g}%. They can't exceed 100%.", "weight")


def save_assessment(i: dict, assessment_id: str | None = None) -> dict:
    if not Course.objects.filter(id=i["courseId"]).exists():
        raise RuleError("Choose a module", "courseId")
    _assert_weights(i, assessment_id)
    values = {"course_id": i["courseId"], "title": i["title"], "kind": i["kind"], "weight": i["weight"], "due_at": parse_instant(i["dueAt"]), "score": i["score"], "done": i["done"]}
    if assessment_id:
        a = Assessment.objects.filter(id=assessment_id).first()
        if not a:
            raise NotFoundError("Assessment not found")
        for k, v in values.items():
            setattr(a, k, v)
        a.save()
        return map_assessment(a)
    return map_assessment(Assessment.objects.create(**values))


def delete_assessment(assessment_id: str) -> None:
    Assessment.objects.filter(id=assessment_id).delete()


# ---------------------------------------------------------------- work logs


def map_log(w: WorkLog) -> dict:
    return {"id": w.id, "date": w.date, "summary": w.summary, "blockers": w.blockers, "hours": w.hours}


def list_work_logs(frm: str | None = None, to: str | None = None) -> list[dict]:
    qs = WorkLog.objects.all()
    if frm:
        qs = qs.filter(date__gte=frm)
    if to:
        qs = qs.filter(date__lte=to)
    return [map_log(w) for w in qs.order_by("-date")]


def upsert_work_log(i: dict) -> dict:
    w, _ = WorkLog.objects.update_or_create(date=i["date"], defaults={"summary": i["summary"], "blockers": i["blockers"], "hours": i["hours"]})
    return map_log(w)


def delete_work_log(log_id: str) -> None:
    WorkLog.objects.filter(id=log_id).delete()
