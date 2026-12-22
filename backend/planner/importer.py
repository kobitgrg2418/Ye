"""Bulk import (CSV / JSON) -> validated rows -> bulk_create inside one transaction.

Every row goes through the same `schemas.parse_*` validators as the forms, so an imported row can never be
something the UI would have rejected. Nothing is written for a dry run.
"""

from __future__ import annotations

import csv
import io
import json
import re
from datetime import UTC, datetime, timedelta

from django.conf import settings
from django.db import transaction

from . import schemas
from .errors import RuleError
from .models import Assessment, Course, Event, Subtask, Task, WorkLog
from .timeutil import end_of_day_utc, add_days_key, today_key, weekday_of_key, zoned_to_utc, parse_instant
from .validation import ValidationFailed

BATCH = 500
KINDS = ["tasks", "events", "courses", "assessments", "worklogs"]

# canonical column -> accepted header spellings (compared lower-case, without spaces/underscores/dashes)
ALIASES = {
    "tasks": {
        "title": ["title", "task", "name"], "description": ["description", "details", "notes"], "type": ["type", "kind"],
        "course": ["course", "module", "coursecode", "courseid"], "project": ["project"], "start": ["start", "startat", "startdate"],
        "due": ["due", "dueat", "duedate", "deadline"], "hours": ["hours", "estimatedhours", "estimate"],
        "priority": ["priority"], "status": ["status"], "tags": ["tags", "tag"], "subtasks": ["subtasks", "steps"],
    },
    "events": {
        "title": ["title", "event", "name"], "type": ["type", "kind"], "start": ["start", "startsat", "starts", "from"],
        "end": ["end", "endsat", "ends", "to"], "location": ["location", "room", "place"], "notes": ["notes", "description"],
        "course": ["course", "module", "coursecode"], "repeat": ["repeat", "recurrence", "recurrencetype"],
        "days": ["days", "weekdays", "recurrencedays"], "until": ["until", "repeatuntil", "recurrenceuntil"],
    },
    "courses": {
        "name": ["name", "course", "module", "title"], "code": ["code", "coursecode"], "lecturer": ["lecturer", "teacher", "instructor"],
        "slots": ["slots", "schedule", "timetable"],
    },
    "assessments": {
        "course": ["course", "module", "coursecode"], "title": ["title", "name", "assessment"], "kind": ["kind", "type"],
        "weight": ["weight", "weightpercent", "percent"], "due": ["due", "dueat", "duedate", "deadline"],
        "score": ["score", "mark", "marks"], "done": ["done", "completed", "complete"],
    },
    "worklogs": {
        "date": ["date", "day"], "summary": ["summary", "log", "work", "description"], "blockers": ["blockers", "blocker", "issues"],
        "hours": ["hours", "hoursworked"],
    },
}

REQUIRED = {"tasks": ["title"], "events": ["title", "start"], "courses": ["name"], "assessments": ["course", "title", "due"], "worklogs": ["date", "summary"]}

TEMPLATES = {
    "tasks": [
        ["title", "type", "course", "project", "start", "due", "hours", "priority", "status", "tags", "subtasks", "description"],
        ["Submit CS6101 report", "assignment", "CS6101", "", "", "2026-12-14 23:59", "6", "1", "todo", "report;urgent", "Outline;Draft;Proofread", "Final write-up"],
        ["Fix login bug", "internship_task", "", "Portal", "", "2026-12-12", "2", "2", "in_progress", "bug", "", ""],
    ],
    "events": [
        ["title", "type", "start", "end", "location", "course", "repeat", "days", "until", "notes"],
        ["Team standup", "meeting", "2026-12-13 10:00", "2026-12-13 10:15", "Office", "", "weekly", "Sun;Mon;Tue;Wed;Thu", "2027-03-01", ""],
        ["Study block", "assignment_work", "2026-12-15 16:00", "2026-12-15 18:00", "Library", "CS6101", "none", "", "", ""],
    ],
    "courses": [
        ["name", "code", "lecturer", "slots"],
        ["Software Engineering", "CS6101", "Dr. Sharma", "Sun 10:00-11:30 class B204; Tue 14:00-16:00 lab Lab 2"],
        ["Databases", "CS5002", "Ms. Gurung", "Mon 09:00-10:30 class A101"],
    ],
    "assessments": [
        ["course", "title", "kind", "weight", "due", "score", "done"],
        ["CS6101", "Coursework 1", "assignment", "40", "2026-12-20 23:59", "", "no"],
        ["CS6101", "Final exam", "exam", "60", "2027-01-15 10:00", "", "no"],
    ],
    "worklogs": [
        ["date", "summary", "blockers", "hours"],
        ["2026-12-07", "Built the invoice export endpoint", "", "6"],
        ["2026-12-08", "Code review and fixed pagination bug", "Waiting on staging access", "5.5"],
    ],
}

DAYS = {"sun": 0, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6}


def template_csv(kind: str) -> str:
    out = io.StringIO()
    csv.writer(out, lineterminator="\n").writerows(TEMPLATES[kind])
    return out.getvalue()


# ------------------------------------------------------------------ reading the file


def _norm(h: str) -> str:
    return re.sub(r"[\s_\-]+", "", str(h)).lower()


def read_rows(kind: str, fmt: str, content: str) -> list[dict]:
    """File text -> list of {canonical_column: value}. Raises RuleError for unreadable files."""
    text = (content or "").lstrip("﻿")
    if not text.strip():
        raise RuleError("The file is empty.", "content")
    if fmt == "json":
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError as e:
            raise RuleError(f"That isn't valid JSON ({e.msg} at line {e.lineno}).", "content")
        if isinstance(parsed, dict):
            parsed = parsed.get("rows") or parsed.get(kind) or [parsed]
        if not isinstance(parsed, list) or not all(isinstance(r, dict) for r in parsed):
            raise RuleError("JSON must be a list of objects, one per row.", "content")
        raw_rows = parsed
    else:
        first = text.splitlines()[0]
        delim = "\t" if first.count("\t") > first.count(",") else (";" if first.count(";") > first.count(",") and kind != "tasks" else ",")
        reader = csv.reader(io.StringIO(text), delimiter=delim)
        table = [r for r in reader if any(c.strip() for c in r)]
        if len(table) < 2:
            raise RuleError("Add a header row and at least one data row.", "content")
        head = [h.strip() for h in table[0]]
        raw_rows = [dict(zip(head, r + [""] * (len(head) - len(r)))) for r in table[1:]]

    lookup = {_norm(a): col for col, names in ALIASES[kind].items() for a in names}
    seen = set()
    rows = []
    for raw in raw_rows:
        row = {}
        for k, v in raw.items():
            col = lookup.get(_norm(k))
            if col:
                row[col] = v
                seen.add(col)
        rows.append(row)
    missing = [c for c in REQUIRED[kind] if c not in seen]
    if missing:
        raise RuleError(f"Missing column{'s' if len(missing) > 1 else ''}: {', '.join(missing)}. Download the template to see the expected columns.", "content")
    if len(rows) > settings.IMPORT_MAX_ROWS:
        raise RuleError(f"That file has {len(rows):,} rows. The limit is {settings.IMPORT_MAX_ROWS:,} per import.", "content")
    return rows


# ------------------------------------------------------------------ cell helpers


def _s(row, key, default=""):
    v = row.get(key)
    if v is None:
        return default
    return v.strip() if isinstance(v, str) else v


def _enum(value, default):
    s = _s({"v": value}, "v")
    if s == "":
        return default
    return re.sub(r"[\s\-]+", "_", str(s).lower())


def _num(value, default):
    if value is None or (isinstance(value, str) and not value.strip()):
        return default
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    try:
        return float(str(value).strip().replace(",", "."))
    except ValueError:
        return str(value)  # the validator turns this into its friendly message


def _int(value, default):
    n = _num(value, default)
    return int(n) if isinstance(n, float) and n.is_integer() else n


def _bool(value, default=False):
    if isinstance(value, bool):
        return value
    s = str(value if value is not None else "").strip().lower()
    if not s:
        return default
    return s in ("1", "true", "yes", "y", "done", "x")


def _list(value) -> list[str]:
    if isinstance(value, list):
        return [str(x).strip() for x in value if str(x).strip()]
    return [p.strip() for p in re.split(r"[;|]", str(value or "")) if p.strip()]


_DATE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_LOCAL = re.compile(r"^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})(?::\d{2})?$")


def _when(value, default_time: str):
    """Local 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM' (Asia/Kathmandu) or a full ISO instant -> ISO string. Bad input is passed through."""
    s = str(value or "").strip()
    if not s:
        return None
    try:
        if _DATE.match(s):
            return zoned_to_utc(s, default_time).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        m = _LOCAL.match(s)
        if m:
            hh, mm = m.group(2).split(":")
            return zoned_to_utc(m.group(1), f"{int(hh):02d}:{mm}").strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except ValueError:
        return s
    return s


def _date_only(value):
    s = str(value or "").strip()
    return s


def _lookup_course(ref, courses) -> tuple[str | None, str | None]:
    """-> (course_id, error). Matches id, code, or name (case-insensitive)."""
    s = str(ref or "").strip()
    if not s:
        return None, None
    hit = courses.get(s.lower())
    if hit:
        return hit, None
    return None, f"No module matches “{s}”. Use its code or name exactly as in Courses."


def _course_index() -> dict[str, str]:
    idx: dict[str, str] = {}
    for c in Course.objects.all():
        idx[c.id.lower()] = c.id
        idx[c.name.strip().lower()] = c.id
        if c.code:
            idx[c.code.strip().lower()] = c.id
    return idx


# ------------------------------------------------------------------ row -> validated dict, per kind


def _task(row, courses):
    cid, err = _lookup_course(row.get("course"), courses)
    subs = [{"title": t, "done": False, "estimatedHours": 0} for t in _list(row.get("subtasks"))]
    raw = {
        "title": _s(row, "title"), "description": _s(row, "description"), "type": _enum(row.get("type"), "assignment"),
        "courseId": cid, "project": _s(row, "project"), "startAt": _when(row.get("start"), "09:00"), "dueAt": _when(row.get("due"), "23:59"),
        "estimatedHours": _num(row.get("hours"), 1), "priority": _int(row.get("priority"), 2), "status": _enum(row.get("status"), "todo"),
        "tags": _list(row.get("tags")), "subtasks": subs,
    }
    return raw, ({"course": err} if err else {})


def _event(row, courses):
    cid, err = _lookup_course(row.get("course"), courses)
    start = _when(row.get("start"), "09:00")
    end = _when(row.get("end"), "10:00") if str(row.get("end") or "").strip() else None
    if end is None and start:
        try:
            end = (parse_instant(start) + timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        except ValueError:
            end = start
    rtype = _enum(row.get("repeat"), "none")
    days = []
    for part in _list(row.get("days")):
        p = part.lower()[:3]
        days.append(DAYS[p] if p in DAYS else (int(part) if part.isdigit() else part))
    raw = {
        "title": _s(row, "title"), "type": _enum(row.get("type"), "personal"), "startsAt": start, "endsAt": end,
        "location": _s(row, "location"), "notes": _s(row, "notes"), "courseId": cid, "taskId": None,
        "recurrence": {"type": rtype, "days": days, "until": _when(row.get("until"), "23:59") if rtype != "none" else None},
    }
    return raw, ({"course": err} if err else {})


_SLOT = re.compile(r"^(\w{3})\w*\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})(?:\s+(class|lab))?(?:\s+(.+))?$", re.I)


def _course(row, courses):
    slots, extra = [], {}
    for part in _list(row.get("slots")):
        m = _SLOT.match(part)
        if not m or m.group(1).lower() not in DAYS:
            extra["slots"] = f"“{part}” isn't a slot. Use e.g. “Sun 10:00-11:30 class B204”."
            continue
        pad = lambda t: f"{int(t.split(':')[0]):02d}:{t.split(':')[1]}"  # noqa: E731
        slots.append({"weekday": DAYS[m.group(1).lower()], "start": pad(m.group(2)), "end": pad(m.group(3)), "kind": (m.group(4) or "class").lower(), "room": (m.group(5) or "").strip()})
    return {"name": _s(row, "name"), "code": _s(row, "code"), "lecturer": _s(row, "lecturer"), "slots": slots}, extra


def _assessment(row, courses):
    cid, err = _lookup_course(row.get("course"), courses)
    if not cid and not err:
        err = "Choose a module"
    raw = {
        "courseId": cid or "x", "title": _s(row, "title"), "kind": _enum(row.get("kind"), "assignment"), "weight": _num(row.get("weight"), 0),
        "dueAt": _when(row.get("due"), "23:59"), "score": _num(row.get("score"), None), "done": _bool(row.get("done")),
    }
    return raw, ({"course": err} if err else {})


def _worklog(row, courses):
    return {"date": _date_only(row.get("date")), "summary": _s(row, "summary"), "blockers": _s(row, "blockers"), "hours": _num(row.get("hours"), 0)}, {}


BUILD = {"tasks": (_task, schemas.parse_task), "events": (_event, schemas.parse_event), "courses": (_course, schemas.parse_course),
         "assessments": (_assessment, schemas.parse_assessment), "worklogs": (_worklog, schemas.parse_worklog)}


def _label(kind: str, d: dict) -> str:
    if kind == "worklogs":
        return f"{d['date']} · {d['summary'][:60]}"
    if kind == "courses":
        return f"{d['code'] + ' · ' if d['code'] else ''}{d['name']}"
    return d["title"]


# ------------------------------------------------------------------ persistence (bulk)


def _utc(s):
    return parse_instant(s) if s else None


def _task_key(title, due):
    return (title.strip().lower(), due)


def _write(kind: str, items: list[dict], dry: bool) -> dict:
    """items are validated and de-duplicated. Returns {created, updated}."""
    if kind == "tasks":
        tasks, subs = [], []
        now = datetime.now(UTC)
        for i in items:
            t = Task(title=i["title"], description=i["description"], type=i["type"], course_id=i["courseId"], project=i["project"],
                     start_at=_utc(i["startAt"]), due_at=_utc(i["dueAt"]), estimated_hours=i["estimatedHours"], priority=i["priority"],
                     status=i["status"], tags=i["tags"], completed_at=now if i["status"] == "done" else None)
            tasks.append(t)
            subs.extend(Subtask(task=t, title=s["title"], done=s["done"], estimated_hours=s["estimatedHours"], position=n) for n, s in enumerate(i["subtasks"]))
        if not dry:
            Task.objects.bulk_create(tasks, batch_size=BATCH)
            Subtask.objects.bulk_create(subs, batch_size=BATCH)
        return {"created": len(tasks), "updated": 0}
    if kind == "events":
        evs = []
        for i in items:
            r = i["recurrence"]
            evs.append(Event(title=i["title"], type=i["type"], starts_at=_utc(i["startsAt"]), ends_at=_utc(i["endsAt"]), location=i["location"],
                             notes=i["notes"], course_id=i["courseId"], recurrence_type=r["type"],
                             recurrence_days=sorted(set(r["days"])) if r["type"] == "weekly" else [],
                             recurrence_until=None if r["type"] == "none" else _utc(r["until"]), source="import"))
        if not dry:
            Event.objects.bulk_create(evs, batch_size=BATCH)
        return {"created": len(evs), "updated": 0}
    if kind == "courses":
        courses, evs = [], []
        today = today_key()
        sunday = add_days_key(today, -weekday_of_key(today))
        for i in items:
            c = Course(name=i["name"], code=i["code"], lecturer=i["lecturer"])
            courses.append(c)
            for s in i["slots"]:
                day = add_days_key(sunday, s["weekday"])
                evs.append(Event(title=f"{i['code'] or i['name']} {'lab' if s['kind'] == 'lab' else 'class'}", type=s["kind"],
                                 starts_at=zoned_to_utc(day, s["start"]), ends_at=zoned_to_utc(day, s["end"]), location=s["room"], course=c,
                                 recurrence_type="weekly", recurrence_days=[s["weekday"]], recurrence_until=end_of_day_utc(add_days_key(today, 150))))
        if not dry:
            Course.objects.bulk_create(courses, batch_size=BATCH)
            Event.objects.bulk_create(evs, batch_size=BATCH)
        return {"created": len(courses), "updated": 0}
    if kind == "assessments":
        rows = [Assessment(course_id=i["courseId"], title=i["title"], kind=i["kind"], weight=i["weight"], due_at=_utc(i["dueAt"]), score=i["score"], done=i["done"]) for i in items]
        if not dry:
            Assessment.objects.bulk_create(rows, batch_size=BATCH)
        return {"created": len(rows), "updated": 0}
    # worklogs: one row per day, so an existing date is updated in place
    have = set(WorkLog.objects.filter(date__in=[i["date"] for i in items]).values_list("date", flat=True))
    rows = [WorkLog(date=i["date"], summary=i["summary"], blockers=i["blockers"], hours=i["hours"]) for i in items]
    if not dry and rows:
        WorkLog.objects.bulk_create(rows, batch_size=BATCH, update_conflicts=True, unique_fields=["date"], update_fields=["summary", "blockers", "hours", "updated_at"])
    updated = sum(1 for i in items if i["date"] in have)
    return {"created": len(items) - updated, "updated": updated}


# ------------------------------------------------------------------ entry point


def run_import(kind: str, fmt: str, content: str, *, dry_run: bool = False, only_if_all_valid: bool = False) -> dict:
    rows = read_rows(kind, fmt, content)
    build, parse = BUILD[kind]
    courses = _course_index() if kind in ("tasks", "events", "assessments") else {}

    errors: list[dict] = []
    valid: list[dict] = []
    skipped: list[dict] = []
    failed_rows: set[int] = set()

    existing: set = set()
    if kind == "tasks":
        existing = {_task_key(t, d.strftime("%Y-%m-%dT%H:%M:%S.000Z") if d else None) for t, d in Task.objects.values_list("title", "due_at")}
    elif kind == "events":
        existing = {(t.strip().lower(), s.strftime("%Y-%m-%dT%H:%M:%S.000Z")) for t, s in Event.objects.values_list("title", "starts_at")}
    elif kind == "courses":
        existing = {(c or n).strip().lower() for n, c in Course.objects.values_list("name", "code")}
    elif kind == "assessments":
        existing = {(cid, t.strip().lower()) for cid, t in Assessment.objects.values_list("course_id", "title")}
    weights: dict[str, float] = {}
    if kind == "assessments":
        for cid, w in Assessment.objects.values_list("course_id", "weight"):
            weights[cid] = weights.get(cid, 0) + w
    seen_dates: dict[str, int] = {}

    for n, row in enumerate(rows, start=1):
        raw, extra = build(row, courses)
        try:
            d = parse(raw)
        except ValidationFailed as e:
            issues = [{"path": i["path"], "message": i["message"]} for i in e.issues]
            if "course" in extra:  # replace the generic placeholder error with the clear lookup message
                issues = [i for i in issues if i["path"] != "courseId"]
            for field, msg in extra.items():
                issues.append({"path": field, "message": msg})
            for i in issues:
                errors.append({"row": n, "field": i["path"].split(".")[0].replace("startsAt", "start").replace("endsAt", "end").replace("startAt", "start").replace("dueAt", "due").replace("estimatedHours", "hours"), "message": i["message"]})
            failed_rows.add(n)
            continue
        if extra:
            for field, msg in extra.items():
                errors.append({"row": n, "field": field, "message": msg})
            failed_rows.add(n)
            continue

        if kind == "tasks":
            key = _task_key(d["title"], d["dueAt"])
        elif kind == "events":
            key = (d["title"].strip().lower(), d["startsAt"])
        elif kind == "courses":
            key = (d["code"] or d["name"]).strip().lower()
        elif kind == "assessments":
            key = (d["courseId"], d["title"].strip().lower())
        else:
            key = d["date"]

        if kind == "worklogs":
            if key in seen_dates:  # the later row for a date wins
                valid[seen_dates[key]] = d
                continue
            seen_dates[key] = len(valid)
        elif key in existing:
            skipped.append({"row": n, "reason": "Already exists", "label": _label(kind, d)})
            continue
        else:
            existing.add(key)

        if kind == "assessments":
            total = weights.get(d["courseId"], 0) + d["weight"]
            if total > 100.0001:
                errors.append({"row": n, "field": "weight", "message": f"Weights for this module would add up to {total:g}%. They can't exceed 100%."})
                failed_rows.add(n)
                continue
            weights[d["courseId"]] = total
        valid.append(d)

    blocked = bool(errors) and only_if_all_valid
    with transaction.atomic():
        res = {"created": 0, "updated": 0} if blocked else _write(kind, valid, dry_run)

    return {
        "kind": kind, "dryRun": dry_run, "imported": not dry_run and not blocked and bool(valid),
        "blocked": blocked, "total": len(rows), "valid": len(valid), "created": 0 if blocked else res["created"],
        "updated": 0 if blocked else res["updated"], "skipped": len(skipped), "failed": len(failed_rows),
        "errorCount": len(errors), "errors": errors[:200], "skippedRows": skipped[:50],
        "preview": [_label(kind, d) for d in valid[:6]],
    }
