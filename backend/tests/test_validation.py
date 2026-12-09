import pytest

from planner import schemas
from planner.validation import ValidationFailed, check_schema


def issues(fn, data):
    with pytest.raises(ValidationFailed) as e:
        fn(data)
    return [f"{i['path']}: {i['message']}" for i in e.value.issues]


TASK = {
    "title": "Networking report", "description": "", "type": "assignment", "courseId": None, "project": "",
    "startAt": "2026-12-08T00:00:00.000Z", "dueAt": "2026-12-10T11:15:00.000Z", "estimatedHours": 4, "priority": 2,
    "status": "todo", "subtasks": [{"title": "Draft", "done": False, "estimatedHours": 1}], "tags": ["cs6102"],
}
EVENT = {
    "title": "Networking class", "type": "class", "startsAt": "2026-12-08T01:15:00.000Z", "endsAt": "2026-12-08T02:45:00.000Z",
    "location": "Room 110", "notes": "", "courseId": None, "taskId": None, "recurrence": {"type": "none", "days": [], "until": None},
}


def test_task_valid():
    assert schemas.parse_task(TASK)["title"] == "Networking report"


def test_task_requires_title_and_trims():
    assert "title: Give the task a title" in issues(schemas.parse_task, {**TASK, "title": "  "})
    assert schemas.parse_task({**TASK, "title": "  hi  "})["title"] == "hi"


@pytest.mark.parametrize("hours,ok", [(0.1, False), (0.25, True), (40, True), (41, False), ("4", False), (None, False)])
def test_task_hours_bounds(hours, ok):
    if ok:
        schemas.parse_task({**TASK, "estimatedHours": hours})
    else:
        assert any(i.startswith("estimatedHours:") for i in issues(schemas.parse_task, {**TASK, "estimatedHours": hours}))


def test_task_due_before_start():
    assert "dueAt: The due date can't be before the start date" in issues(schemas.parse_task, {**TASK, "dueAt": "2026-12-01T00:00:00.000Z"})


def test_task_allows_no_dates():
    schemas.parse_task({**TASK, "startAt": None, "dueAt": None})


def test_task_subtask_and_priority_errors():
    assert issues(schemas.parse_task, {**TASK, "subtasks": [{"title": "", "done": False, "estimatedHours": 1}]})[0].startswith("subtasks.0.title")
    assert any(i.startswith("priority") for i in issues(schemas.parse_task, {**TASK, "priority": 5}))
    assert any(i.startswith("priority") for i in issues(schemas.parse_task, {**TASK, "priority": 1.5}))
    assert any(i.startswith("status") for i in issues(schemas.parse_task, {**TASK, "status": "later"}))


def test_task_rejects_non_objects():
    assert issues(schemas.parse_task, [1, 2])[0].endswith("Expected an object")


def test_event_valid_and_end_after_start():
    schemas.parse_event(EVENT)
    assert "endsAt: End time must be after the start time" in issues(schemas.parse_event, {**EVENT, "endsAt": EVENT["startsAt"]})
    assert "endsAt: End time must be after the start time" in issues(schemas.parse_event, {**EVENT, "endsAt": "2026-12-08T00:00:00.000Z"})


def test_event_weekly_needs_a_weekday():
    rec = {"type": "weekly", "days": [], "until": None}
    assert "recurrence.days: Pick at least one weekday" in issues(schemas.parse_event, {**EVENT, "recurrence": rec})
    schemas.parse_event({**EVENT, "recurrence": {**rec, "days": [0, 3]}})


def test_event_repeat_end_after_first_occurrence():
    rec = {"type": "daily", "days": [], "until": "2026-12-01T00:00:00.000Z"}
    assert "recurrence.until: The end date must be after the first occurrence" in issues(schemas.parse_event, {**EVENT, "recurrence": rec})


def test_event_bad_dates_and_weekdays():
    assert any(i.startswith("startsAt") for i in issues(schemas.parse_event, {**EVENT, "startsAt": "tomorrow"}))
    assert any("recurrence.days" in i for i in issues(schemas.parse_event, {**EVENT, "recurrence": {"type": "weekly", "days": [7], "until": None}}))


def test_course_and_slots():
    course = {"name": "Networking", "code": "CS6102", "lecturer": "Ms. Gurung", "slots": [{"weekday": 1, "start": "07:00", "end": "08:30", "kind": "class", "room": "110"}]}
    schemas.parse_course(course)
    bad = {**course, "slots": [{**course["slots"][0], "end": "06:00"}]}
    assert "slots.0.end: End must be after the start" in issues(schemas.parse_course, bad)
    assert any(i.startswith("slots.0.start") for i in issues(schemas.parse_course, {**course, "slots": [{**course["slots"][0], "start": "7am"}]}))
    assert any(i.startswith("name") for i in issues(schemas.parse_course, {**course, "name": "A"}))


def test_assessment_weight_bounds():
    a = {"courseId": "c1", "title": "CW1", "kind": "assignment", "weight": 40, "dueAt": "2026-12-20T11:15:00.000Z", "score": None, "done": False}
    schemas.parse_assessment(a)
    assert any(i.startswith("weight") for i in issues(schemas.parse_assessment, {**a, "weight": 101}))
    assert any(i.startswith("weight") for i in issues(schemas.parse_assessment, {**a, "weight": -1}))
    assert any(i.startswith("courseId") for i in issues(schemas.parse_assessment, {**a, "courseId": ""}))


def test_worklog():
    log = {"date": "2026-12-07", "summary": "Fixed the bug", "blockers": "", "hours": 6.5}
    schemas.parse_worklog(log)
    assert len(issues(schemas.parse_worklog, {"date": "07/12/2026", "summary": "", "blockers": "", "hours": 20})) == 3


def test_settings_window_rules():
    s = {"userName": "Kobit", "workStart": "07:00", "workEnd": "22:00", "breakMinutes": 10, "breakEveryMinutes": 90, "model": "llama3.1:8b", "timezone": "Asia/Kathmandu", "company": "", "weeklyLearningGoal": ""}
    schemas.parse_settings(s)
    assert "workEnd: Your day must end after it starts" in issues(schemas.parse_settings, {**s, "workEnd": "06:00"})
    assert "workEnd: Give yourself a window of at least 4 hours" in issues(schemas.parse_settings, {**s, "workStart": "09:00", "workEnd": "12:30"})
    schemas.parse_settings({**s, "workStart": "09:00", "workEnd": "13:00"})
    assert any(i.startswith("breakMinutes") for i in issues(schemas.parse_settings, {**s, "breakMinutes": 2}))
    assert any(i.startswith("model") for i in issues(schemas.parse_settings, {**s, "model": " "}))


def test_text_request():
    assert any(i.startswith("text") for i in issues(schemas.parse_text_request, {"text": "hi"}))
    assert schemas.parse_text_request({"text": " submit report Friday 5pm "}) == "submit report Friday 5pm"


def test_ai_plan_schema():
    block = {"taskId": "T1", "title": "Report", "date": "2026-12-08", "start": "18:00", "end": "19:30", "kind": "focus", "reason": "Due soon"}
    plan = {"summary": "s", "blocks": [block], "unscheduled": []}
    assert check_schema(plan, schemas.AI_PLAN) == []
    assert check_schema({**plan, "blocks": [{**block, "start": "6pm"}]}, schemas.AI_PLAN)
    assert check_schema({**plan, "blocks": [{**block, "kind": "break"}]}, schemas.AI_PLAN)
    assert check_schema({"summary": "s"}, schemas.AI_PLAN)


def test_ai_breakdown_and_review_counts():
    def st(n):
        return {"subtasks": [{"title": f"Step {i}", "estimatedHours": 1} for i in range(n)]}

    assert check_schema(st(3), schemas.AI_BREAKDOWN) and not check_schema(st(4), schemas.AI_BREAKDOWN)
    assert not check_schema(st(8), schemas.AI_BREAKDOWN) and check_schema(st(9), schemas.AI_BREAKDOWN)
    base = {"headline": "h", "wins": [], "slipped": []}
    assert check_schema({**base, "suggestions": ["a", "b"]}, schemas.AI_REVIEW)
    assert not check_schema({**base, "suggestions": ["a", "b", "c"]}, schemas.AI_REVIEW)


def test_ai_nullable_and_priority_range():
    parsed = {"kind": "task", "title": "t", "taskType": "assignment", "eventType": None, "date": None, "time": None, "endTime": None, "estimatedHours": None, "priority": None, "courseCode": None, "notes": ""}
    assert check_schema(parsed, schemas.AI_PARSED) == []
    assert check_schema({**parsed, "priority": 7}, schemas.AI_PARSED)
    assert check_schema({**parsed, "taskType": "nonsense"}, schemas.AI_PARSED)
