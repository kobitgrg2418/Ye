from planner.scheduler import find_conflicts, merge_intervals, repair_plan, subtract_intervals
from planner.timeutil import MINUTE, ms, zoned_to_utc

DAY = "2026-12-08"


def at(hhmm, day=DAY):
    return ms(zoned_to_utc(day, hhmm))


def win(day=DAY):
    return {"start": at("07:00", day), "end": at("22:00", day)}


def block(start, end, **extra):
    return {"taskId": "t1", "title": "Report", "start": at(start), "end": at(end), "kind": "focus", "reason": "", **extra}


BASE = dict(window_for=lambda _ms: win(), break_minutes=10, break_every_minutes=90)
FIXED = [{"start": at("10:00"), "end": at("17:00")}]


def test_merge_intervals():
    assert merge_intervals([{"start": 5, "end": 8}, {"start": 1, "end": 6}, {"start": 10, "end": 12}]) == [{"start": 1, "end": 8}, {"start": 10, "end": 12}]


def test_free_slots_around_busy_time():
    free = subtract_intervals({"start": 0, "end": 100}, [{"start": 20, "end": 40}, {"start": 90, "end": 120}])
    assert free == [{"start": 0, "end": 20}, {"start": 40, "end": 90}]


def test_conflicts_between_overlapping_events():
    pairs = find_conflicts([{"id": "a", "start": 0, "end": 10}, {"id": "b", "start": 5, "end": 15}, {"id": "c", "start": 20, "end": 30}])
    assert pairs == [["a", "b"]]


def test_keeps_a_valid_block_untouched():
    r = repair_plan([block("18:00", "19:00")], fixed=FIXED, **BASE)
    assert len(r["blocks"]) == 1 and r["blocks"][0]["start"] == at("18:00") and not r["unscheduled"]


def test_never_overlaps_fixed_events():
    r = repair_plan([block("09:30", "11:00")], fixed=FIXED, **BASE)
    assert r["blocks"]
    for b in r["blocks"]:
        assert b["start"] >= at("17:00") or b["end"] <= at("10:00")


def test_moves_blocks_that_start_before_the_working_window():
    r = repair_plan([block("05:00", "06:00")], fixed=[], **BASE)
    assert r["blocks"][0]["start"] >= at("07:00")


def test_drops_a_block_when_nothing_fits():
    r = repair_plan([block("21:30", "23:30")], fixed=[{"start": at("07:00"), "end": at("21:45")}], **BASE)
    assert r["blocks"] == [] and "No free time" in r["unscheduled"][0]["reason"]


def test_rejects_hallucinated_task_ids():
    r = repair_plan([block("18:00", "19:00", taskId="ghost")], fixed=FIXED, known_task_ids={"t1"}, **BASE)
    assert r["blocks"] == [] and "does not exist" in r["unscheduled"][0]["reason"]


def test_splits_long_runs_and_inserts_a_break():
    r = repair_plan([block("17:00", "20:00")], fixed=FIXED, **BASE)
    focus = [b for b in r["blocks"] if b["kind"] == "focus"]
    breaks = [b for b in r["blocks"] if b["kind"] == "break"]
    assert len(focus) >= 2 and len(breaks) >= 1
    assert breaks[0]["end"] - breaks[0]["start"] == 10 * MINUTE
    assert all(f["end"] - f["start"] <= 90 * MINUTE for f in focus)


def test_caps_time_per_task_at_its_remaining_estimate():
    r = repair_plan([block("18:00", "20:00")], fixed=FIXED, task_budget_minutes={"t1": 60}, **BASE)
    assert sum(b["end"] - b["start"] for b in r["blocks"] if b["kind"] == "focus") <= 60 * MINUTE


def test_internship_tasks_may_sit_inside_the_shift_but_study_tasks_may_not():
    opts = dict(fixed=FIXED, fixed_for_work=[], work_task_ids={"work"}, **BASE)
    work = repair_plan([block("11:00", "12:00", taskId="work")], **opts)
    assert work["blocks"][0]["start"] == at("11:00")
    study = repair_plan([block("11:00", "12:00", taskId="study")], **opts)
    assert study["blocks"][0]["start"] >= at("17:00")


def test_nothing_before_not_before():
    r = repair_plan([block("08:00", "09:00")], fixed=[], not_before=at("12:00"), **BASE)
    assert r["blocks"][0]["start"] >= at("12:00")


def test_blocks_never_overlap_each_other():
    r = repair_plan([block("18:00", "19:30"), block("18:30", "19:30", taskId="t2", title="Lab")], fixed=FIXED, **BASE)
    ordered = sorted(r["blocks"], key=lambda b: b["start"])
    assert all(ordered[i]["start"] >= ordered[i - 1]["end"] for i in range(1, len(ordered)))
