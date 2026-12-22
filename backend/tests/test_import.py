import json

import pytest

pytestmark = pytest.mark.usefixtures("seeded")


def imp(api, kind, content, fmt="csv", **opts):
    return api.post(f"import/{kind}", {"format": fmt, "content": content, **opts})


def test_templates_import_cleanly_for_every_kind(api):
    from planner import importer
    from planner.models import Course

    # courses first so the course references in the other templates resolve
    Course.objects.all().delete()
    for kind in ["courses", "tasks", "events", "assessments", "worklogs"]:
        status, text = api.get(f"import/template/{kind}")
        assert status == 200 and text.splitlines()[0].startswith(("title", "name", "course", "date"))
        status, res = imp(api, kind, importer.template_csv(kind))
        assert status == 200 and res["failed"] == 0 and res["created"] + res["updated"] == 2, (kind, res)


def test_tasks_csv_creates_rows_subtasks_and_local_times(api):
    csv_text = "Title,Type,Course,Due,Hours,Priority,Tags,Subtasks\nWrite report,assignment,CS6101,2026-12-20,4,1,a;b,Plan;Draft\n"
    from planner.models import Course

    Course.objects.create(name="Software Engineering", code="CS6101")
    status, res = imp(api, "tasks", csv_text)
    assert status == 200 and res["created"] == 1 and res["imported"]
    _, tasks = api.get("tasks?q=Write%20report")
    t = tasks["tasks"][0]
    assert t["courseCode"] == "CS6101" and t["tags"] == ["a", "b"] and [s["title"] for s in t["subtasks"]] == ["Plan", "Draft"]
    assert t["dueAt"] == "2026-12-20T18:14:00.000Z"  # 23:59 Asia/Kathmandu (+05:45)


def test_row_errors_use_form_messages_and_dry_run_writes_nothing(api):
    from planner.models import Task

    before = Task.objects.count()
    text = "title,due,hours,priority\nGood,2026-12-20,2,1\n,2026-12-20,2,1\nBad hours,2026-12-20,99,1\nBad date,nope,1,1\nBad prio,2026-12-20,1,9\n"
    status, res = imp(api, "tasks", text, dryRun=True)
    assert status == 200 and res["total"] == 5 and res["valid"] == 1 and res["failed"] == 4 and res["created"] == 1
    msgs = {(e["row"], e["field"]): e["message"] for e in res["errors"]}
    assert msgs[(2, "title")] == "Give the task a title"
    assert "capped at 40" in msgs[(3, "hours")]
    assert msgs[(4, "due")] == "Pick a valid date and time"
    assert msgs[(5, "priority")] == "Priority is 1 to 4"
    assert Task.objects.count() == before and not res["imported"]


def test_only_if_all_valid_blocks_everything(api):
    from planner.models import Task

    before = Task.objects.count()
    status, res = imp(api, "tasks", "title\nOk one\n" + "x" * 200 + "\n", onlyIfAllValid=True)
    assert status == 200 and res["blocked"] and res["created"] == 0 and Task.objects.count() == before
    status, res = imp(api, "tasks", "title\nOk one\n" + "x" * 200 + "\n")
    assert res["created"] == 1 and Task.objects.count() == before + 1


def test_duplicates_skipped_across_file_and_database(api):
    text = "title,due\nDup,2026-12-20\nDup,2026-12-20\nOther,2026-12-20\n"
    _, first = imp(api, "tasks", text)
    assert first["created"] == 2 and first["skipped"] == 1
    _, again = imp(api, "tasks", text)
    assert again["created"] == 0 and again["skipped"] == 3 and not again["imported"]


def test_unknown_course_is_a_clear_row_error(api):
    _, res = imp(api, "tasks", "title,course\nA,NOPE999\n")
    assert res["failed"] == 1 and "No module matches" in res["errors"][0]["message"] and res["errors"][0]["field"] == "course"


def test_json_array_and_wrapped_rows_and_aliases(api):
    rows = [{"Task": "From JSON", "Deadline": "2026-12-22", "Estimate": 3}]
    assert imp(api, "tasks", json.dumps(rows), "json")[1]["created"] == 1
    assert imp(api, "tasks", json.dumps({"rows": [{"title": "Wrapped"}]}), "json")[1]["created"] == 1
    status, res = imp(api, "tasks", "{nope", "json")
    assert status == 422 and "valid JSON" in res["error"]["message"]


def test_bad_files_are_422(api):
    assert imp(api, "tasks", "   ")[0] == 422
    assert imp(api, "tasks", "title\n")[0] == 422
    status, res = imp(api, "tasks", "foo,bar\n1,2\n")
    assert status == 422 and "Missing column: title" in res["error"]["message"]
    assert imp(api, "nothing", "a")[0] == 404
    assert api.get("import/template/nothing")[0] == 404
    assert api.post("import/tasks", {"format": "csv"})[0] == 422


def test_events_weekly_recurrence_and_default_end(api):
    text = "title,type,start,days,repeat,until\nStandup,meeting,2026-12-13 10:00,Sun;Tue,weekly,2027-02-01\nLunch,break,2026-12-13 13:00,,,\n"
    status, res = imp(api, "events", text)
    assert res["created"] == 2, res
    from planner.models import Event

    e = Event.objects.get(title="Standup")
    assert e.recurrence_type == "weekly" and e.recurrence_days == [0, 2] and e.source == "import"
    lunch = Event.objects.get(title="Lunch")
    assert (lunch.ends_at - lunch.starts_at).total_seconds() == 3600
    _, bad = imp(api, "events", "title,start,end\nBackwards,2026-12-13 10:00,2026-12-13 09:00\n")
    assert bad["errors"][0]["message"] == "End time must be after the start time"


def test_courses_with_slots_create_weekly_events(api):
    from planner.models import Course, Event

    text = 'name,code,slots\nCloud Computing,CC7001,"Sun 10:00-11:30 class B1; Tue 14:00-16:00 lab Lab 2"\n'
    _, res = imp(api, "courses", text)
    assert res["created"] == 1
    c = Course.objects.get(code="CC7001")
    evs = Event.objects.filter(course=c)
    assert evs.count() == 2 and set(evs.values_list("type", flat=True)) == {"class", "lab"}
    _, bad = imp(api, "courses", "name,slots\nX1,Someday whenever\n")
    assert bad["failed"] == 1 and "isn't a slot" in bad["errors"][0]["message"]


def test_assessment_weights_are_enforced_including_within_the_file(api):
    from planner.models import Course

    c = Course.objects.create(name="Weights", code="WT1")
    text = "course,title,weight,due\nWT1,A,60,2026-12-20\nWT1,B,30,2026-12-21\nWT1,C,20,2026-12-22\n"
    _, res = imp(api, "assessments", text)
    assert res["created"] == 2 and res["failed"] == 1 and "exceed 100%" in res["errors"][0]["message"]
    assert c.assessments.count() == 2


def test_worklogs_upsert_by_date_last_row_wins(api):
    from planner.models import WorkLog

    text = "date,summary,hours\n2026-12-01,First draft,2\n2026-12-01,Final version,6\n2026-12-02,Another day,4\n"
    _, res = imp(api, "worklogs", text)
    assert res["created"] == 2 and res["updated"] == 0
    assert WorkLog.objects.get(date="2026-12-01").summary == "Final version"
    _, res = imp(api, "worklogs", "date,summary,hours\n2026-12-01,Edited again,7\n2026-12-03,New day,3\n")
    assert res["created"] == 1 and res["updated"] == 1
    w = WorkLog.objects.get(date="2026-12-01")
    assert (w.summary, w.hours) == ("Edited again", 7)


def test_bom_semicolon_and_tab_files(api):
    assert imp(api, "worklogs", "﻿date\tsummary\thours\n2026-11-01\tTabbed row\t3\n")[1]["created"] == 1
    assert imp(api, "courses", "name;code\nSemi Course;SC1\n")[1]["created"] == 1


def test_bulk_two_thousand_rows(api, django_assert_max_num_queries):
    from planner.models import Subtask, Task

    n = 2000
    lines = ["title,type,due,hours,priority,tags,subtasks"] + [f"Bulk task {i},assignment,2026-12-{(i % 28) + 1:02d} 18:00,1,2,bulk,Step A;Step B" for i in range(n)]
    before = Task.objects.count()
    with django_assert_max_num_queries(30):
        status, res = imp(api, "tasks", "\n".join(lines))
    assert status == 200 and res["created"] == n and res["failed"] == 0
    assert Task.objects.count() == before + n and Subtask.objects.filter(task__title__startswith="Bulk task").count() == 2 * n


def test_row_limit(api, settings):
    settings.IMPORT_MAX_ROWS = 3
    status, res = imp(api, "tasks", "title\n" + "\n".join(f"t{i}" for i in range(5)))
    assert status == 422 and "limit is 3" in res["error"]["message"]
