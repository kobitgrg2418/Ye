"""Context handed to the planning prompts. Task ids are aliased T1, T2... so a small model cannot garble uuids."""

from __future__ import annotations

import math

from .constants import FIXED_EVENT_TYPES, is_work_task_type
from .data import get_settings, list_tasks, load_occurrences
from .scheduler import merge_intervals, subtract_intervals
from .timeutil import MINUTE, add_days_key, day_end_utc, day_start_utc, format_local, iso, local_date_key, ms, now_ms, today_key, zoned_to_utc

HOUR = 3_600_000


def make_window_for(settings: dict):
    def window_for(at_ms: float) -> dict:
        key = local_date_key(at_ms)
        return {"start": ms(zoned_to_utc(key, settings["workStart"])), "end": ms(zoned_to_utc(key, settings["workEnd"]))}

    return window_for


def is_fixed(type_: str) -> bool:
    return type_ in FIXED_EVENT_TYPES


def relevant_tasks(all_tasks: list[dict], horizon_key: str, limit: int = 20) -> list[dict]:
    """Tasks worth showing to a small local model: open, and due soon (or important)."""
    horizon = iso(day_end_utc(add_days_key(horizon_key, 14)))
    keep = []
    for t in all_tasks:
        if t["status"] == "done":
            continue
        if t["dueAt"]:
            ok = t["dueAt"] <= horizon
        else:
            ok = t["priority"] <= 2 or t["status"] == "in_progress"
        if ok:
            keep.append(t)
    return keep[:limit]


def _iv(o: dict) -> dict:
    return {"start": ms(o["start"]), "end": ms(o["end"])}


def build_plan_ctx(dates: list[str], replan: bool = False) -> dict:
    settings = get_settings()
    window_for = make_window_for(settings)
    occ = load_occurrences(iso(day_start_utc(dates[0])), iso(day_end_utc(dates[-1])))
    now = now_ms()
    not_before = math.ceil(now / (5 * MINUTE)) * 5 * MINUTE if dates[0] <= today_key() else 0

    fixed_occ = [o for o in occ if is_fixed(o["type"])]
    flexible = [o for o in occ if not is_fixed(o["type"]) and not (replan and o.get("source") == "ai" and ms(o["start"]) > now)]

    fixed_all = merge_intervals([_iv(o) for o in [*fixed_occ, *flexible]])
    fixed_no_shift = merge_intervals([_iv(o) for o in [*[o for o in fixed_occ if o["type"] != "internship_shift"], *flexible]])

    days = []
    for date in dates:
        noon = ms(day_start_utc(date)) + 12 * HOUR
        base = window_for(noon)
        win = {"start": max(base["start"], not_before), "end": base["end"]}
        free = subtract_intervals(win, fixed_all) if win["end"] > win["start"] else []
        work_free = subtract_intervals(win, fixed_no_shift) if win["end"] > win["start"] else []
        shift_free = [i for w in work_free for i in subtract_intervals(w, free) if i["end"] - i["start"] >= 15 * MINUTE]
        days.append({
            "date": date,
            "weekday": format_local(noon, "EEE"),
            "fixed": [{**_iv(o), "title": o["title"]} for o in fixed_occ if local_date_key(o["start"]) == date],
            "free": [i for i in free if i["end"] - i["start"] >= 15 * MINUTE],
            "shiftFree": shift_free,
        })

    tasks = relevant_tasks(list_tasks(open=True), dates[-1])
    alias = {f"T{i + 1}": t["id"] for i, t in enumerate(tasks)}
    rev = {t["id"]: f"T{i + 1}" for i, t in enumerate(tasks)}

    scheduled: dict[str, float] = {}
    for o in flexible:
        if o.get("taskId"):
            scheduled[o["taskId"]] = scheduled.get(o["taskId"], 0) + (ms(o["end"]) - ms(o["start"])) / MINUTE
    budget = {t["id"]: max(0, (t["estimatedHours"] - t["focusedHours"]) * 60 - scheduled.get(t["id"], 0)) for t in tasks}

    return {
        "settings": settings, "days": days, "tasks": tasks, "alias": alias, "rev": rev,
        "fixedAll": fixed_all, "fixedNoShift": fixed_no_shift, "windowFor": window_for, "notBefore": not_before,
        "workTaskIds": {t["id"] for t in tasks if is_work_task_type(t["type"])},
        "knownTaskIds": {t["id"] for t in tasks}, "budget": budget,
    }
