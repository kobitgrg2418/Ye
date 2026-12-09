"""Default settings and realistic demo data for an empty database. Idempotent."""

from __future__ import annotations

from django.conf import settings as dj
from django.db import transaction

from .models import Assessment, Course, Event, Settings, Subtask, Task, WorkLog
from .timeutil import add_days_key, end_of_day_utc, today_key, weekday_of_key, zoned_to_utc

COURSES = [
    {
        "name": "Advanced Web Development", "code": "CS6101", "lecturer": "Mr. Sharma",
        "slots": [(0, "07:00", "08:30", "class", "Room 204"), (3, "17:30", "19:30", "lab", "Lab 2")],
        "assessments": [("Coursework 1: REST API", "assignment", 40, 5, "17:00"), ("Final exam", "exam", 60, 26, "10:00")],
    },
    {
        "name": "Networking and Security", "code": "CS6102", "lecturer": "Ms. Gurung",
        "slots": [(1, "07:00", "08:30", "class", "Room 110"), (4, "07:00", "08:30", "class", "Room 110")],
        "assessments": [("Network design report", "assignment", 30, 3, "17:00"), ("Security exam", "exam", 70, 21, "10:00")],
    },
    {
        "name": "Data Analytics", "code": "CS6103", "lecturer": "Dr. Thapa",
        "slots": [(2, "07:00", "08:30", "class", "Room 301"), (5, "17:30", "19:30", "lab", "Lab 1")],
        "assessments": [("Power BI dashboard", "assignment", 50, 9, "17:00"), ("Viva presentation", "presentation", 50, 17, "13:00")],
    },
    {
        "name": "Mobile App Development", "code": "CS6104", "lecturer": "Mr. Rai",
        "slots": [(3, "07:00", "08:30", "class", "Room 207"), (0, "17:30", "19:30", "lab", "Lab 3")],
        "assessments": [("Flutter app prototype", "assignment", 60, 12, "17:00"), ("Written exam", "exam", 40, 28, "10:00")],
    },
]

TICKETS = [
    ("Fix pagination bug in orders table", 3, 2, 2, ["bug"]),
    ("Add unit tests for invoice service", 4, 3, 4, ["testing"]),
    ("Build settings page for admin panel", 6, 2, 6, ["feature"]),
    ("Review PR: auth refactor", 1.5, 1, 1, ["review"]),
    ("Document deployment steps", 2, 4, 8, ["docs"]),
]


@transaction.atomic
def seed_database(force: bool = False) -> None:
    if not Settings.objects.exists():
        Settings.objects.create(
            id="1", model=dj.OLLAMA_MODEL, timezone=dj.APP_TIMEZONE, company="Himalayan Tech Pvt. Ltd.",
            weekly_learning_goal="Finish the TypeScript generics chapter and build one small Next.js feature end to end.",
        )
    if Course.objects.exists() and not force:
        return

    today = today_key()
    # Anchor recurring series on the Sunday that starts this week, so the whole week has events.
    sunday = add_days_key(today, -weekday_of_key(today))
    until = end_of_day_utc(add_days_key(today, 120))

    def at(day: str, hhmm: str):
        return zoned_to_utc(day, hhmm)

    for c in COURSES:
        course = Course.objects.create(name=c["name"], code=c["code"], lecturer=c["lecturer"])
        for weekday, start, end, kind, room in c["slots"]:
            day = add_days_key(sunday, weekday)
            Event.objects.create(
                title=f"{c['code']} {'Lab' if kind == 'lab' else 'Class'}", type=kind, starts_at=at(day, start), ends_at=at(day, end),
                location=room, course=course, recurrence_type="weekly", recurrence_days=[weekday], recurrence_until=until,
            )
        for title, kind, weight, in_days, hour in c["assessments"]:
            Assessment.objects.create(course=course, title=title, kind=kind, weight=weight, due_at=at(add_days_key(today, in_days), hour))
        title, kind, _w, in_days, hour = c["assessments"][0]
        task = Task.objects.create(
            title=title, description=f"{c['name']}: {title}", type="exam_prep" if kind == "exam" else "assignment", course=course,
            due_at=at(add_days_key(today, in_days), hour), estimated_hours=8, priority=1 if in_days <= 5 else 2,
            status="in_progress" if in_days <= 3 else "todo", tags=[c["code"].lower()],
        )
        for pos, (t, h, done) in enumerate([
            ("Read the brief and marking criteria", 0.5, True), ("Draft the main deliverable", 4, False),
            ("Review, test and polish", 2, False), ("Submit before the deadline", 0.5, False),
        ]):
            Subtask.objects.create(task=task, title=t, estimated_hours=h, position=pos, done=done)

    # Internship: shift Sunday..Friday 10:00-17:00 + daily standup
    Event.objects.create(title="Internship shift", type="internship_shift", starts_at=at(sunday, "10:00"), ends_at=at(sunday, "17:00"),
                         location="Office, Pokhara", recurrence_type="weekly", recurrence_days=[0, 1, 2, 3, 4, 5], recurrence_until=until)
    Event.objects.create(title="Team standup", type="meeting", starts_at=at(sunday, "10:15"), ends_at=at(sunday, "10:30"),
                         location="Office", recurrence_type="weekly", recurrence_days=[0, 1, 2, 3, 4, 5], recurrence_until=until)

    for title, hours, priority, in_days, tags in TICKETS:
        Task.objects.create(title=title, type="internship_task", project="Admin portal", due_at=at(add_days_key(today, in_days), "16:30"),
                            estimated_hours=hours, priority=priority, status="in_progress" if in_days <= 2 else "todo", tags=tags)

    for title, type_, hours, priority, tags, in_days, hour in [
        ("Gym: upper body", "personal", 1.5, 4, ["health"], 1, "20:00"),
        ("Paint watercolor study", "personal", 2, 4, ["art"], 6, "21:00"),
        ("Learn Django models chapter", "learning", 3, 3, ["django"], 5, "21:00"),
    ]:
        Task.objects.create(title=title, type=type_, estimated_hours=hours, priority=priority, tags=tags, due_at=at(add_days_key(today, in_days), hour))

    WorkLog.objects.get_or_create(
        date=add_days_key(today, -1),
        defaults={"summary": "Reproduced the pagination bug and wrote a failing test.", "blockers": "Waiting on staging database access.", "hours": 6.5},
    )
