from planner.recurrence import expand_events
from planner.timeutil import (
    add_days_key, format_local, iso, local_date_key, local_time, relative_due, week_start_key, weekday_of_key, work_day_keys, zoned_to_utc,
)
from planner.days import plan_week_days, remaining_work_days


def mk(**over):
    ev = {
        "id": "e1", "startsAt": iso(zoned_to_utc("2026-12-06", "07:00")), "endsAt": iso(zoned_to_utc("2026-12-06", "08:30")),
        "recurrenceType": "weekly", "recurrenceDays": [0, 3], "recurrenceUntil": None,
    }
    ev.update(over)
    return ev


def rng(a, b):
    return iso(zoned_to_utc(a, "00:00")), iso(zoned_to_utc(b, "00:00"))


def test_single_events_overlapping_the_range():
    e = mk(recurrenceType="none", recurrenceDays=[])
    assert len(expand_events([e], *rng("2026-12-06", "2026-12-07"))) == 1
    assert len(expand_events([e], *rng("2026-12-08", "2026-12-09"))) == 0


def test_weekly_days_keep_local_time_of_day():
    occ = expand_events([mk()], *rng("2026-12-06", "2026-12-20"))
    assert [local_date_key(o["start"]) for o in occ] == ["2026-12-06", "2026-12-09", "2026-12-13", "2026-12-16"]
    assert {local_time(o["start"]) for o in occ} == {"07:00"}
    assert all(o["recurring"] for o in occ)


def test_daily_events():
    assert len(expand_events([mk(recurrenceType="daily", recurrenceDays=[])], *rng("2026-12-06", "2026-12-09"))) == 3


def test_stops_at_the_end_date():
    until = iso(zoned_to_utc("2026-12-10", "23:59"))
    occ = expand_events([mk(recurrenceUntil=until)], *rng("2026-12-06", "2026-12-31"))
    assert [local_date_key(o["start"]) for o in occ] == ["2026-12-06", "2026-12-09"]


def test_nothing_before_the_first_occurrence():
    assert expand_events([mk()], *rng("2026-11-29", "2026-12-06")) == []


def test_stable_occurrence_ids():
    [a] = expand_events([mk()], *rng("2026-12-06", "2026-12-07"))
    assert a["occurrenceId"] == f"e1@{a['start']}"


def test_week_runs_sunday_to_friday():
    assert weekday_of_key("2026-12-06") == 0 and weekday_of_key("2026-12-12") == 6
    assert week_start_key("2026-12-08") == "2026-12-06"
    assert work_day_keys("2026-12-08") == ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]
    assert add_days_key("2026-12-31", 1) == "2027-01-01"


def test_remaining_days_roll_over_after_friday():
    assert remaining_work_days("2026-12-09") == ["2026-12-09", "2026-12-10", "2026-12-11"]
    assert remaining_work_days("2026-12-12")[0] == "2026-12-13"
    assert plan_week_days("2026-12-06", "2026-12-08")[0] == "2026-12-08"


def test_kathmandu_offset_and_formatting():
    assert iso(zoned_to_utc("2026-12-08", "07:00")) == "2026-12-08T01:15:00.000Z"
    assert local_time("2026-12-08T01:15:00.000Z") == "07:00"
    assert format_local("2026-12-08T01:15:00.000Z", "EEE yyyy-MM-dd HH:mm") == "Tue 2026-12-08 07:00"
    assert format_local("2026-12-08T01:15:00.000Z", "d MMM") == "8 Dec"


def test_relative_due_levels():
    now = "2026-12-08T04:00:00.000Z"
    assert relative_due("2026-12-08T02:00:00.000Z", now)["level"] == "overdue"
    assert relative_due("2026-12-08T10:00:00.000Z", now)["level"] == "today"
    assert relative_due("2026-12-09T04:00:00.000Z", now)["level"] == "soon"
    assert relative_due("2026-12-20T04:00:00.000Z", now)["level"] == "later"
