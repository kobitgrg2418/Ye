from __future__ import annotations

import math

from .aicontext import HOUR, is_fixed, make_window_for
from .data import get_settings, list_courses, list_tasks, load_occurrences
from .scheduler import find_conflicts, merge_intervals, subtract_intervals, total_minutes
from .timeutil import add_days_key, day_end_utc, day_start_utc, iso, local_date_key, ms, now_ms, relative_due, today_key, week_start_key, work_day_keys


def js_round(x: float) -> int:
    """Math.round semantics (halves go up), so numbers match what the old backend produced."""
    return math.floor(x + 0.5)


def r1(x: float) -> float:
    return js_round(x * 10) / 10


def _iv(o: dict) -> dict:
    return {"start": ms(o["start"]), "end": ms(o["end"])}


def day_capacity(settings: dict, date: str, occ: list[dict]) -> dict:
    """Free minutes in a day's working window: outside the internship shift (uni) and inside it (work)."""
    win = make_window_for(settings)(ms(day_start_utc(date)) + 12 * HOUR)
    fixed = [o for o in occ if local_date_key(o["start"]) == date and is_fixed(o["type"])]
    all_busy = merge_intervals([_iv(o) for o in fixed])
    no_shift = merge_intervals([_iv(o) for o in fixed if o["type"] != "internship_shift"])
    uni = total_minutes(subtract_intervals(win, all_busy))
    work = max(0, total_minutes(subtract_intervals(win, no_shift)) - uni)
    return {"uni": uni, "work": work}


def task_score(t: dict, now: float) -> float:
    s = (5 - t["priority"]) * 40 + (20 if t["status"] == "in_progress" else 0)
    if t["dueAt"]:
        h = (ms(t["dueAt"]) - now) / HOUR
        s += 1000 if h < 0 else 500 if h < 24 else 220 if h < 72 else 80 if h < 168 else 0
    return s


def get_dashboard(date: str | None = None) -> dict:
    date = date or today_key()
    settings = get_settings()
    now = now_ms()
    week_days = work_day_keys(date)
    wk_start = iso(day_start_utc(week_start_key(date)))
    wk_end = iso(day_end_utc(add_days_key(week_start_key(date), 6)))

    week_occ = load_occurrences(wk_start, wk_end)
    timeline = [o for o in week_occ if local_date_key(o["start"]) == date]
    open_tasks = list_tasks(open=True)
    all_tasks = list_tasks()

    priorities = sorted(open_tasks, key=lambda t: -task_score(t, now))[:3]

    # Deadline radar: next 7 days + anything overdue
    horizon = now + 7 * 24 * HOUR
    radar = [
        {
            "id": f"task-{t['id']}", "kind": "task", "title": t["title"], "subtitle": t["courseCode"] or t["project"] or "",
            "dueAt": t["dueAt"], "level": relative_due(t["dueAt"], now)["level"], "taskId": t["id"],
        }
        for t in open_tasks if t["dueAt"] and ms(t["dueAt"]) <= horizon
    ]
    task_keys = {f"{t['title']}|{t['dueAt']}" for t in open_tasks}
    for c in list_courses():
        for a in c["assessments"]:
            if a["done"] or ms(a["dueAt"]) > horizon or f"{a['title']}|{a['dueAt']}" in task_keys:
                continue
            radar.append({
                "id": f"assessment-{a['id']}", "kind": "assessment", "title": a["title"], "subtitle": f"{c['code']} · {a['weight']:g}%",
                "dueAt": a["dueAt"], "level": relative_due(a["dueAt"], now)["level"],
            })
    radar.sort(key=lambda r: r["dueAt"])

    # Workload
    today_cap = day_capacity(settings, date, week_occ)
    today_avail = (today_cap["uni"] + today_cap["work"]) / 60
    planned = sum((ms(o["end"]) - ms(o["start"])) / HOUR for o in timeline if not is_fixed(o["type"]) and o["type"] != "break")
    week_avail = 0.0
    for d in week_days:
        c = day_capacity(settings, d, week_occ)
        week_avail += (c["uni"] + c["work"]) / 60
    week_required = sum(max(0, t["estimatedHours"] - t["focusedHours"]) for t in open_tasks if t["dueAt"] and t["dueAt"] < wk_end)

    # Stats
    done_this_week = sum(1 for t in all_tasks if t["completedAt"] and wk_start <= t["completedAt"] < wk_end)
    hours_focused = sum(
        (ms(o["end"]) - ms(o["start"])) / HOUR
        for o in week_occ if o["type"] in ("assignment_work", "internship_task") and ms(o["end"]) <= now
    )

    streak = 0
    for i in range(90):
        day = add_days_key(date, -i)
        due = [t for t in all_tasks if t["dueAt"] and local_date_key(t["dueAt"]) == day]
        all_done = all(t["status"] == "done" for t in due)
        completed = any(t["completedAt"] and local_date_key(t["completedAt"]) == day for t in all_tasks)
        satisfied = all_done and (completed or len(due) > 0)
        if satisfied:
            streak += 1
        elif i == 0:
            continue
        else:
            break

    return {
        "date": date,
        "userName": settings["userName"],
        "now": iso(now),
        "timeline": timeline,
        "priorities": priorities,
        "radar": radar,
        "workload": {
            "todayPlannedHours": r1(planned),
            "todayAvailableHours": r1(today_avail),
            "weekRequiredHours": r1(week_required),
            "weekAvailableHours": r1(week_avail),
            "todayPct": js_round(planned / today_avail * 100) if today_avail > 0 else 0,
            "weekPct": js_round(week_required / week_avail * 100) if week_avail > 0 else 0,
        },
        "stats": {"tasksDoneThisWeek": done_this_week, "streak": streak, "hoursFocused": r1(hours_focused)},
        "conflicts": find_conflicts([
            {"id": o["occurrenceId"], **_iv(o)} for o in timeline if is_fixed(o["type"]) and o["type"] != "internship_shift"
        ]),
    }
