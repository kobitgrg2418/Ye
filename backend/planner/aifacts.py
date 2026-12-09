from __future__ import annotations

from .aicontext import HOUR, is_fixed, relevant_tasks
from .data import get_settings, list_tasks, list_work_logs, load_occurrences
from .timeutil import add_days_key, day_end_utc, day_start_utc, format_local, iso, local_time, ms, now_ms, today_key, week_start_key


def _r(n: float) -> float:
    from .dashboard import r1

    return r1(n)


def review_facts(week_of: str | None = None) -> dict:
    week_of = week_of or today_key()
    start = week_start_key(week_of)
    nxt = add_days_key(start, 7)
    frm = iso(day_start_utc(start))
    to = iso(day_end_utc(add_days_key(start, 6)))
    tasks = list_tasks()
    occ = load_occurrences(frm, to)
    hours = {"university": 0.0, "internship": 0.0, "personal": 0.0}
    for o in occ:
        if is_fixed(o["type"]) and o["type"] not in ("class", "lab", "exam"):
            continue
        if ms(o["end"]) > now_ms():
            continue
        h = (ms(o["end"]) - ms(o["start"])) / HOUR
        if o["type"] in ("class", "lab", "exam", "assignment_work"):
            hours["university"] += h
        elif o["type"] in ("internship_shift", "internship_task", "meeting"):
            hours["internship"] += h
        elif o["type"] != "break":
            hours["personal"] += h
    logs = list_work_logs(start, add_days_key(start, 6))
    now = now_ms()
    return {
        "weekLabel": f"{format_local(frm, 'd MMM')} to {format_local(add_days_key(start, 5), 'd MMM')}",
        "done": [t["title"] for t in tasks if t["completedAt"] and frm <= t["completedAt"] < to],
        "slipped": [t["title"] for t in tasks if t["status"] != "done" and t["dueAt"] and frm <= t["dueAt"] < to and ms(t["dueAt"]) < now],
        "hours": {k: _r(v) for k, v in hours.items()},
        "workLogHours": _r(sum(l["hours"] for l in logs)),
        "blockers": [l["blockers"] for l in logs if l["blockers"]],
        "nextWeekDue": [
            t["title"] for t in tasks
            if t["status"] != "done" and t["dueAt"] and iso(day_start_utc(nxt)) <= t["dueAt"] < iso(day_end_utc(add_days_key(nxt, 6)))
        ],
    }


def snapshot_text() -> tuple[str, dict]:
    """Compact snapshot (next 7 days) for chat and the daily briefing. Task ids are short aliases."""
    settings = get_settings()
    today = today_key()
    occ = load_occurrences(iso(day_start_utc(today)), iso(day_end_utc(add_days_key(today, 6))))
    tasks = relevant_tasks(list_tasks(open=True), today, 25)
    alias: dict[str, str] = {}
    lines = [
        f"Now: {format_local(now_ms(), 'EEEE yyyy-MM-dd HH:mm')} ({settings['timezone']}). Week runs Sunday to Friday. Working window {settings['workStart']}-{settings['workEnd']}.",
        "",
        "CALENDAR (next 7 days)",
    ]
    last_day = ""
    for o in occ:
        day = format_local(o["start"], "EEE yyyy-MM-dd")
        if day != last_day:
            lines.append(day)
            last_day = day
        lines.append(f"  {local_time(o['start'])}-{local_time(o['end'])} {o['title']} ({o['type']})")
    lines += ["", "OPEN TASKS (id | title | type | due | hours left | priority 1=urgent | status)"]
    for i, t in enumerate(tasks):
        alias[f"T{i + 1}"] = t["id"]
        due = format_local(t["dueAt"], "EEE yyyy-MM-dd HH:mm") if t["dueAt"] else "no due date"
        left = max(0, t["estimatedHours"] - t["focusedHours"])
        lines.append(f"T{i + 1} | {t['title']} | {t['type']} | {due} | {left:g}h | {t['priority']} | {t['status']}")
    return "\n".join(lines), alias
