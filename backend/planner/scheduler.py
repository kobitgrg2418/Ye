"""Deterministic scheduling. The model only *proposes* blocks; everything here decides what is valid:
no overlap with fixed events, inside the working window, breaks enforced, per-task budgets.

All times are epoch milliseconds. An interval is a dict {"start": ms, "end": ms}.
"""

from __future__ import annotations

import math
from typing import Callable

from .timeutil import MINUTE

Interval = dict
FIVE = 5 * MINUTE


def merge_intervals(items: list[Interval]) -> list[Interval]:
    ordered = sorted(({"start": i["start"], "end": i["end"]} for i in items if i["end"] > i["start"]), key=lambda i: i["start"])
    out: list[Interval] = []
    for i in ordered:
        if out and i["start"] <= out[-1]["end"]:
            out[-1]["end"] = max(out[-1]["end"], i["end"])
        else:
            out.append(i)
    return out


def subtract_intervals(window: Interval, busy: list[Interval]) -> list[Interval]:
    """Free sub-intervals of `window` once `busy` is removed."""
    free: list[Interval] = []
    cursor = window["start"]
    for b in merge_intervals(busy):
        if b["end"] <= cursor:
            continue
        if b["start"] >= window["end"]:
            break
        if b["start"] > cursor:
            free.append({"start": cursor, "end": min(b["start"], window["end"])})
        cursor = max(cursor, b["end"])
    if cursor < window["end"]:
        free.append({"start": cursor, "end": window["end"]})
    return free


def overlaps(a: Interval, b: Interval) -> bool:
    return a["start"] < b["end"] and b["start"] < a["end"]


def total_minutes(items: list[Interval]) -> float:
    return sum((i["end"] - i["start"]) / MINUTE for i in items)


def find_conflicts(items: list[dict]) -> list[list[str]]:
    """Pairs of overlapping items (by id). Items carry id, start, end."""
    ordered = sorted(items, key=lambda i: i["start"])
    pairs: list[list[str]] = []
    for i in range(len(ordered)):
        for j in range(i + 1, len(ordered)):
            if ordered[j]["start"] >= ordered[i]["end"]:
                break
            if ordered[i]["id"] != ordered[j]["id"]:
                pairs.append([ordered[i]["id"], ordered[j]["id"]])
    return pairs


def available_minutes(win: Interval, fixed: list[Interval]) -> float:
    return total_minutes(subtract_intervals(win, fixed))


def _first_fit(desired: float, dur: float, win: Interval, busy: list[Interval]):
    c = max(desired, win["start"])
    for _ in range(500):
        hit = next((b for b in busy if b["start"] < c + dur and c < b["end"]), None)
        if hit is None:
            return c if c + dur <= win["end"] else None
        c = hit["end"]
    return None


def _snap(value: float, direction: str = "up") -> int:
    return int(math.ceil(value / FIVE) * FIVE) if direction == "up" else int(math.floor(value / FIVE) * FIVE)


def repair_plan(
    blocks: list[dict],
    *,
    window_for: Callable[[float], Interval],
    fixed: list[Interval],
    break_minutes: int,
    break_every_minutes: int,
    fixed_for_work: list[Interval] | None = None,
    work_task_ids: set[str] | None = None,
    known_task_ids: set[str] | None = None,
    task_budget_minutes: dict[str, float] | None = None,
    not_before: float | None = None,
    min_block_minutes: int = 25,
) -> dict:
    """Take model-proposed blocks (taskId, title, start, end, kind, reason; times in ms) and make them valid.

    Never trusts the model: rejects unknown tasks and malformed times, moves blocks out of fixed events and the
    working window (or shrinks/drops them), splits blocks longer than `break_every_minutes`, inserts breaks between
    long runs, and caps total time per task at its remaining estimate.
    """
    adjustments: list[str] = []
    unscheduled: list[dict] = []
    min_block = min_block_minutes * MINUTE
    break_ms = break_minutes * MINUTE
    every_ms = break_every_minutes * MINUTE
    fixed_m = merge_intervals(fixed)
    fixed_work = merge_intervals(fixed_for_work if fixed_for_work is not None else fixed)
    work_task_ids = work_task_ids or set()

    # 1. Sanitize and split long blocks
    queue: list[dict] = []
    for b in sorted((x for x in blocks if x["kind"] != "break"), key=lambda x: x["start"]):
        if known_task_ids is not None and b.get("taskId") and b["taskId"] not in known_task_ids:
            unscheduled.append({"taskId": None, "title": b["title"], "reason": "The plan referenced a task that does not exist, so it was dropped."})
            continue
        if not (math.isfinite(b["start"]) and math.isfinite(b["end"])) or b["end"] <= b["start"]:
            unscheduled.append({"taskId": b.get("taskId"), "title": b["title"], "reason": "The proposed time was invalid."})
            continue
        start = _snap(b["start"], "down")
        end = _snap(b["end"], "up")
        while end - start > every_ms:
            queue.append({**b, "start": start, "end": start + every_ms})
            start += every_ms
        queue.append({**b, "start": start, "end": end})

    # 2. Place sequentially
    placed: list[dict] = []
    out: list[dict] = []
    used: dict[str, float] = {}
    run = 0.0
    prev: dict | None = None

    def fixed_between(frm: float, to: float) -> bool:
        return any(f["start"] < to and f["end"] > frm for f in fixed_m)

    for b in queue:
        is_work = bool(b.get("taskId")) and b["taskId"] in work_task_ids
        static_busy = fixed_work if is_work else fixed_m
        win = window_for(b["start"])
        dur = b["end"] - b["start"]

        tid = b.get("taskId")
        if tid and task_budget_minutes is not None and tid in task_budget_minutes:
            left = task_budget_minutes[tid] * MINUTE - used.get(tid, 0)
            if left < 15 * MINUTE:
                unscheduled.append({"taskId": tid, "title": b["title"], "reason": "Already fully scheduled for its estimated hours."})
                continue
            if dur > left:
                dur = _snap(left, "down")
                adjustments.append(f"Trimmed “{b['title']}” to its remaining estimate.")

        busy = [*static_busy, *placed, *out]
        desired = max(b["start"], win["start"], not_before or 0)

        same_day = window_for(prev["start"])["start"] == win["start"] if prev else False
        break_after_prev = False
        if prev and same_day and desired - prev["end"] < break_ms and run + dur > every_ms and not fixed_between(prev["end"], desired):
            desired = prev["end"] + break_ms
            break_after_prev = True

        start_at = _first_fit(desired, dur, win, busy)
        if start_at is None:
            # Shrink into the first free slot that is big enough, searching the whole window.
            free = [f for f in subtract_intervals(win, busy) if f["end"] > max(desired, not_before or 0)]
            slot = next((f for f in free if min(f["end"], win["end"]) - max(f["start"], desired) >= min_block), None)
            if slot:
                start_at = max(slot["start"], desired)
                dur = min(dur, slot["end"] - start_at)
                dur = _snap(dur, "down")
                adjustments.append(f"Shortened “{b['title']}” to fit the free time.")
        if start_at is None or dur < min_block:
            unscheduled.append({"taskId": tid, "title": b["title"], "reason": "No free time left that day inside your working hours."})
            continue
        snapped = _snap(start_at, "up")
        start_at = snapped
        if snapped + dur > win["end"] or any(x["start"] < snapped + dur and snapped < x["end"] for x in busy):
            retry = _first_fit(snapped, dur, win, busy)
            if retry is None:
                unscheduled.append({"taskId": tid, "title": b["title"], "reason": "No free time left that day inside your working hours."})
                continue
            start_at = retry

        if abs(start_at - b["start"]) >= 5 * MINUTE:
            adjustments.append(f"Moved “{b['title']}” to avoid a clash or the day's limits.")

        gap = start_at - prev["end"] if (prev and same_day) else float("inf")
        broke_run = prev is None or not same_day or gap >= break_ms or fixed_between(prev["end"], start_at)
        if broke_run:
            run = 0
        if break_after_prev and prev and start_at - prev["end"] >= break_ms and not fixed_between(prev["end"], prev["end"] + break_ms):
            out.append({"taskId": None, "title": "Break", "start": prev["end"], "end": prev["end"] + break_ms, "kind": "break", "reason": "Short rest after a long focus run."})

        block = {**b, "start": start_at, "end": start_at + dur}
        placed.append(block)
        run += dur
        prev = block
        if tid:
            used[tid] = used.get(tid, 0) + dur

    result = sorted([*placed, *out], key=lambda x: x["start"])
    return {
        "blocks": result,
        "unscheduled": unscheduled,
        "adjustments": list(dict.fromkeys(adjustments)),
        "focusMinutes": total_minutes(placed),
    }
