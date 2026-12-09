import pytest

pytestmark = pytest.mark.usefixtures("seeded")

TASK = {
    "title": "Write unit tests", "description": "", "type": "assignment", "courseId": None, "project": "", "startAt": None,
    "dueAt": "2026-12-20T11:15:00.000Z", "estimatedHours": 2, "priority": 2, "status": "todo", "tags": ["x"],
    "subtasks": [{"title": "Plan", "done": False, "estimatedHours": 0.5}, {"title": "Write", "done": False, "estimatedHours": 1.5}],
}


def test_seed_is_idempotent(db):
    from planner.models import Course
    from planner.seed import seed_database

    n = Course.objects.count()
    seed_database()
    assert Course.objects.count() == n == 4


def test_unknown_routes_methods_and_json(api, client):
    assert api.delete("dashboard")[0] == 405
    res = client.post("/api/tasks", data="{not json", content_type="application/json")
    assert res.status_code == 400 and res.json()["error"]["code"] == "bad_json"


def test_task_lifecycle(api):
    status, task = api.post("tasks", TASK)
    assert status == 201 and task["completedAt"] is None and [s["position"] for s in task["subtasks"]] == [0, 1]

    status, listed = api.get("tasks?q=write%20unit")
    assert status == 200 and [t["id"] for t in listed["tasks"]] == [task["id"]]

    sub = task["subtasks"][0]
    assert api.patch(f"subtasks/{sub['id']}", {"done": True})[0] == 200
    edited = {**TASK, "title": "Write more tests", "subtasks": [{"id": sub["id"], "title": "Plan", "done": True, "estimatedHours": 0.5}]}
    status, updated = api.put(f"tasks/{task['id']}", edited)
    assert status == 200 and updated["title"] == "Write more tests" and len(updated["subtasks"]) == 1 and updated["subtasks"][0]["done"] is True

    status, done = api.patch(f"tasks/{task['id']}", {"status": "done"})
    assert done["status"] == "done" and done["completedAt"]
    assert api.patch(f"tasks/{task['id']}", {"status": "todo"})[1]["completedAt"] is None

    assert api.delete(f"tasks/{task['id']}")[0] == 200
    assert api.get(f"tasks/{task['id']}")[0] == 404


def test_task_validation_returns_field_issues(api):
    status, body = api.post("tasks", {**TASK, "title": "", "estimatedHours": 99, "subtasks": [{"title": "", "done": False, "estimatedHours": 1}]})
    assert status == 422
    err = body["error"]
    assert err["code"] == "validation_error"
    assert {i["path"] for i in err["issues"]} == {"title", "estimatedHours", "subtasks.0.title"}
    assert err["fields"]["fieldErrors"]["subtasks"] == ["Describe the subtask"]


def test_task_filters(api):
    open_ids = {t["id"] for t in api.get("tasks?open=1")[1]["tasks"]}
    all_tasks = api.get("tasks")[1]["tasks"]
    assert len(all_tasks) == 12  # 4 coursework + 5 tickets + 3 personal
    assert open_ids == {t["id"] for t in all_tasks}
    assert all(t["type"] == "internship_task" for t in api.get("tasks?type=internship_task")[1]["tasks"])
    due = api.get("tasks?dueTo=2026-01-01T00:00:00Z")[1]["tasks"]
    assert due == []
    # sorted by due date, undated last
    dated = [t["dueAt"] for t in all_tasks if t["dueAt"]]
    assert dated == sorted(dated)


def test_event_crud_conflicts_and_move(api):
    ev = {
        "title": "Study group", "type": "meeting", "startsAt": "2026-12-14T08:00:00.000Z", "endsAt": "2026-12-14T09:00:00.000Z", "location": "",
        "notes": "", "courseId": None, "taskId": None, "recurrence": {"type": "none", "days": [], "until": None},
    }
    status, a = api.post("events", ev)
    assert status == 201 and a["recurrenceType"] == "none" and a["startsAt"] == ev["startsAt"]
    api.post("events", {**ev, "title": "Clash", "startsAt": "2026-12-14T08:30:00.000Z", "endsAt": "2026-12-14T09:30:00.000Z"})
    status, res = api.get("events?from=2026-12-14T00:00:00Z&to=2026-12-15T00:00:00Z")
    assert status == 200 and len(res["conflicts"]) == 1

    status, moved = api.patch(f"events/{a['id']}", {"startsAt": "2026-12-14T10:00:00.000Z", "endsAt": "2026-12-14T11:00:00.000Z"})
    assert moved["startsAt"] == "2026-12-14T10:00:00.000Z"
    assert api.patch(f"events/{a['id']}", {"startsAt": "2026-12-14T10:00:00.000Z", "endsAt": "2026-12-14T10:00:00.000Z"})[0] == 422
    assert api.patch(f"events/{a['id']}", {**ev, "title": "Renamed"})[1]["title"] == "Renamed"
    assert api.delete(f"events/{a['id']}")[0] == 200
    assert api.patch("events/missing", {"startsAt": ev["startsAt"], "endsAt": ev["endsAt"]})[0] == 404


def test_moving_a_recurring_event_changes_time_of_day_for_the_series(api):
    _, res = api.get("events?from=2026-12-14T00:00:00Z&to=2026-12-21T00:00:00Z")
    cls = next(o for o in res["occurrences"] if o["type"] == "class" and o["title"] == "CS6101 Class")
    # drag it from 07:00 to 09:00 on a different day: only the time of day should change
    status, moved = api.patch(f"events/{cls['id']}", {"startsAt": "2026-12-16T03:15:00.000Z", "endsAt": "2026-12-16T04:45:00.000Z"})
    assert status == 200 and moved["startsAt"][11:16] == "03:15" and moved["recurrenceType"] == "weekly"
    assert moved["startsAt"][:10] == cls["startsAt"][:10]


def test_events_requires_a_range(api):
    status, body = api.get("events")
    assert status == 400 and body["error"]["code"] == "bad_request"


def test_course_with_slots_and_assessment_weights(api):
    course = {"name": "Cloud Computing", "code": "CS6105", "lecturer": "Dr. K", "slots": [{"weekday": 2, "start": "09:00", "end": "10:30", "kind": "class", "room": "R1"}]}
    status, c = api.post("courses", course)
    assert status == 201 and c["slots"][0]["weekday"] == 2 and c["slots"][0]["start"] == "09:00"

    status, c2 = api.put(f"courses/{c['id']}", {**course, "slots": []})
    assert c2["slots"] == []

    a = {"courseId": c["id"], "title": "CW1", "kind": "assignment", "weight": 60, "dueAt": "2026-12-30T11:15:00.000Z", "score": None, "done": False}
    assert api.post("assessments", a)[0] == 201
    status, body = api.post("assessments", {**a, "title": "CW2", "weight": 50})
    assert status == 422 and body["error"]["issues"][0]["path"] == "weight"
    status, ok = api.post("assessments", {**a, "title": "CW2", "weight": 40})
    assert status == 201
    assert api.put(f"assessments/{ok['id']}", {**a, "title": "CW2", "weight": 40, "done": True})[1]["done"] is True
    assert api.post("assessments", {**a, "courseId": "nope"})[0] == 422
    assert api.delete(f"assessments/{ok['id']}")[0] == 200

    assert api.delete(f"courses/{c['id']}")[0] == 200
    assert all(x["id"] != c["id"] for x in api.get("courses")[1]["courses"])


def test_worklog_upsert_per_day(api):
    log = {"date": "2026-12-08", "summary": "Wrote the importer", "blockers": "", "hours": 5}
    _, first = api.post("worklogs", log)
    _, second = api.post("worklogs", {**log, "hours": 6})
    assert first["id"] == second["id"] and second["hours"] == 6
    logs = api.get("worklogs?from=2026-12-08&to=2026-12-08")[1]["logs"]
    assert len(logs) == 1
    assert api.delete(f"worklogs/{first['id']}")[0] == 200


def test_settings_roundtrip(api):
    _, s = api.get("settings")
    assert s["workStart"] == "07:00" and s["timezone"] == "Asia/Kathmandu"
    status, saved = api.put("settings", {**s, "userName": "Sita", "breakMinutes": 15})
    assert status == 200 and saved["userName"] == "Sita" and api.get("settings")[1]["breakMinutes"] == 15
    assert api.put("settings", {**s, "workEnd": "06:00"})[0] == 422


def test_dashboard_shape(api):
    status, d = api.get("dashboard")
    assert status == 200
    assert set(d) == {"date", "userName", "now", "timeline", "priorities", "radar", "workload", "stats", "conflicts"}
    assert len(d["priorities"]) == 3 and set(d["workload"]) == {"todayPlannedHours", "todayAvailableHours", "weekRequiredHours", "weekAvailableHours", "todayPct", "weekPct"}
    assert d["conflicts"] == []  # the standup sits inside the shift, which is treated as a container
    assert [r["dueAt"] for r in d["radar"]] == sorted(r["dueAt"] for r in d["radar"])


def test_review_facts_without_ai(api):
    status, body = api.get("ai/weekly-review")
    assert status == 200 and set(body["facts"]) == {"weekLabel", "done", "slipped", "hours", "workLogHours", "blockers", "nextWeekDue"}


def test_admin_uses_the_jazzmin_theme(client, db):
    from django.contrib.auth import get_user_model

    get_user_model().objects.create_superuser("root", "", "pw")
    client.login(username="root", password="pw")
    res = client.get("/admin/")
    assert res.status_code == 200 and b"jazzmin" in res.content.lower()
    assert b"Tasks" in client.get("/admin/planner/").content
