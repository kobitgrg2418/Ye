import pytest

from planner.timeutil import add_days_key, today_key, weekday_of_key

pytestmark = pytest.mark.usefixtures("seeded")


def future_weekday(weekday=1):
    """The next given weekday strictly after today, so 'now' never constrains the plan."""
    key = add_days_key(today_key(), 1)
    while weekday_of_key(key) != weekday:
        key = add_days_key(key, 1)
    return key


def plan_reply(date, *blocks, unscheduled=()):
    return {
        "summary": "A focused day.",
        "blocks": [{"taskId": t, "title": "x", "date": date, "start": s, "end": e, "kind": "focus", "reason": "Due soon"} for t, s, e in blocks],
        "unscheduled": list(unscheduled),
    }


def test_health_reports_ollama_state(api, fake_ollama):
    status, body = api.get("ai/health")
    assert status == 200 and body["status"] == "online"
    fake_ollama.installed = []
    assert api.get("ai/health")[1]["status"] == "model_missing"


def test_ai_endpoints_return_proper_errors_when_ollama_is_down(api, settings):
    settings.OLLAMA_BASE_URL = "http://127.0.0.1:9"
    status, body = api.post("ai/plan-day", {})
    assert status == 503 and body["error"]["code"] == "ai_offline"
    assert api.post("ai/chat", {"messages": [{"role": "user", "content": "hi"}]})[0] == 503


def test_plan_day_is_validated_repaired_and_only_saved_on_accept(api, fake_ollama):
    date = future_weekday(1)  # Monday: class 07:00-08:30, shift 10:00-17:00
    fake_ollama.reply(plan_reply(
        date,
        ("T1", "07:30", "09:00"),   # clashes with the class
        ("T2", "11:00", "12:00"),   # study task inside the internship shift
        ("T99", "18:00", "19:00"),  # hallucinated id
    ))
    status, plan = api.post("ai/plan-day", {"date": date})
    assert status == 200 and plan["kind"] == "day"
    ids = {t["id"] for t in api.get("tasks")[1]["tasks"]}
    assert plan["blocks"] and all(b["taskId"] in ids for b in plan["blocks"] if b["kind"] != "break")
    assert any("does not exist" in u["reason"] or "task that does not exist" in u["reason"] for u in plan["unscheduled"])

    _, events = api.get(f"events?from={date}T00:00:00Z&to={add_days_key(date, 2)}T00:00:00Z")
    fixed = [o for o in events["occurrences"] if o["type"] in ("class", "lab", "meeting", "exam", "internship_shift")]
    from planner.timeutil import ms

    for b in plan["blocks"]:
        if b["kind"] == "break":
            continue
        task_type = next(t["type"] for t in api.get("tasks")[1]["tasks"] if t["id"] == b["taskId"])
        for f in fixed:
            if f["type"] == "internship_shift" and task_type == "internship_task":
                continue
            assert not (ms(b["start"]) < ms(f["end"]) and ms(f["start"]) < ms(b["end"])), (b, f["title"])

    # nothing was saved yet
    before = len(api.get(f"events?from={date}T00:00:00Z&to={add_days_key(date, 1)}T00:00:00Z")[1]["occurrences"])
    status, accepted = api.post("ai/accept-plan", {"kind": plan["kind"], "summary": plan["summary"], "blocks": plan["blocks"]})
    assert status == 201 and accepted["created"] == len(plan["blocks"])
    after = api.get(f"events?from={date}T00:00:00Z&to={add_days_key(date, 1)}T00:00:00Z")[1]["occurrences"]
    assert len(after) == before + len(plan["blocks"])
    assert {o["source"] for o in after if o["planId"]} == {"ai"}


def test_plan_prompt_uses_aliases_not_uuids(api, fake_ollama):
    date = future_weekday(2)
    fake_ollama.reply(plan_reply(date))
    api.post("ai/plan-day", {"date": date})
    user = fake_ollama.requests[0]["messages"][1]["content"]
    assert "T1 |" in user and "free for study/personal tasks" in user
    task_id = api.get("tasks")[1]["tasks"][0]["id"]
    assert task_id not in user


def test_plan_week_covers_remaining_days(api, fake_ollama):
    fake_ollama.reply({"summary": "Week", "blocks": [], "unscheduled": [{"taskId": "T1", "title": "x", "reason": "Too big"}]})
    status, plan = api.post("ai/plan-week", {})
    assert status == 200 and plan["kind"] == "week" and plan["unscheduled"][0]["reason"] == "Too big"


def test_replan_returns_changes(api, fake_ollama):
    fake_ollama.reply({**plan_reply(today_key()), "changes": ["Moved the report earlier."]})
    status, plan = api.post("ai/replan", {})
    assert status == 200 and plan["kind"] == "replan" and plan["changes"] == ["Moved the report earlier."]


def test_replan_accept_replaces_future_ai_events(api, fake_ollama):
    date = future_weekday(3)
    block = {"id": "b1", "taskId": None, "title": "Study", "start": f"{date}T14:00:00.000Z", "end": f"{date}T15:00:00.000Z", "kind": "focus", "reason": "r"}
    api.post("ai/accept-plan", {"kind": "day", "summary": "s", "blocks": [block]})
    api.post("ai/accept-plan", {"kind": "replan", "summary": "s", "blocks": [{**block, "title": "Study v2"}]})
    occ = api.get(f"events?from={date}T00:00:00Z&to={add_days_key(date, 1)}T00:00:00Z")[1]["occurrences"]
    assert [o["title"] for o in occ if o["source"] == "ai"] == ["Study v2"]


def test_accept_plan_validates_input(api):
    status, body = api.post("ai/accept-plan", {"kind": "day", "summary": "", "blocks": []})
    assert status == 422 and body["error"]["issues"][0]["path"] == "blocks"


def test_parse_task_prefills_a_valid_task(api, fake_ollama):
    cs = next(c for c in api.get("courses")[1]["courses"] if c["code"] == "CS6102")
    fake_ollama.reply({
        "kind": "task", "title": "Network report", "taskType": "assignment", "eventType": None, "date": "2026-12-11", "time": "17:00",
        "endTime": None, "estimatedHours": 400, "priority": 2, "courseCode": "cs6102", "notes": "",
    })
    status, body = api.post("ai/parse-task", {"text": "network report friday 5pm"})
    assert status == 200
    task = body["prefill"]["task"]
    assert task["courseId"] == cs["id"] and task["estimatedHours"] == 40 and task["dueAt"] == "2026-12-11T11:15:00.000Z"
    # the prefill must itself pass the task validator the form uses
    assert api.post("tasks", task)[0] == 201


def test_parse_task_event(api, fake_ollama):
    fake_ollama.reply({
        "kind": "event", "title": "Sync", "taskType": None, "eventType": "meeting", "date": "2026-12-14", "time": "10:00",
        "endTime": "09:00", "estimatedHours": None, "priority": None, "courseCode": None, "notes": "",
    })
    ev = api.post("ai/parse-task", {"text": "sync monday 10am"})[1]["prefill"]["event"]
    assert ev["endsAt"] == "2026-12-14T05:15:00.000Z"  # bad end time ignored: one hour after 10:00 local
    assert api.post("events", ev)[0] == 201


def test_breakdown_clamps_hours(api, fake_ollama):
    task = api.get("tasks")[1]["tasks"][0]
    fake_ollama.reply({"subtasks": [{"title": f"  Step {i} ", "estimatedHours": h} for i, h in enumerate([0.1, 1.1, 2, 99])]})
    status, body = api.post("ai/breakdown", {"taskId": task["id"]})
    assert status == 200 and [s["estimatedHours"] for s in body["subtasks"]] == [0.25, 1, 2, 40]
    assert body["subtasks"][0]["title"] == "Step 0" and not any(s["done"] for s in body["subtasks"])
    assert api.post("ai/breakdown", {"taskId": "nope"})[0] == 404


def test_briefing_is_cached_and_maps_aliases(api, fake_ollama):
    fake_ollama.reply({"briefing": "Busy day.", "priorities": [{"taskId": "T1", "title": "Report", "why": "Due"}, {"taskId": "T77", "title": "Ghost", "why": "?"}]})
    _, first = api.get("ai/briefing")
    assert first["cached"] is False and first["priorities"][0]["taskId"] and first["priorities"][1]["taskId"] is None
    _, second = api.get("ai/briefing")
    assert second["cached"] is True and len(fake_ollama.requests) == 1
    fake_ollama.reply({"briefing": "Again.", "priorities": []})
    assert api.get("ai/briefing?refresh=1")[1]["cached"] is False


def test_weekly_review(api, fake_ollama):
    fake_ollama.reply({"headline": "Solid week.", "wins": ["Shipped"], "slipped": [], "suggestions": ["a", "b", "c"]})
    status, body = api.post("ai/weekly-review", {})
    assert status == 200 and body["review"]["headline"] == "Solid week." and "facts" in body
    assert fake_ollama.requests[0]["options"]["temperature"] == 0.3


def test_chat_streams_plain_text(client, fake_ollama):
    import json

    fake_ollama.reply(["You are ", "free after ", "17:00."])
    res = client.post("/api/ai/chat", data=json.dumps({"messages": [{"role": "user", "content": "am I free tonight?"}]}), content_type="application/json")
    assert res.status_code == 200 and res["Content-Type"].startswith("text/plain")
    assert b"".join(res.streaming_content).decode() == "You are free after 17:00."
    system = fake_ollama.requests[0]["messages"][0]["content"]
    assert "CALENDAR" in system and "OPEN TASKS" in system


def test_chat_validates_and_reports_model_missing(api, fake_ollama):
    assert api.post("ai/chat", {"messages": []})[0] == 422
    fake_ollama.reply({"status": 404, "error": "model not found"})
    status, body = api.post("ai/chat", {"messages": [{"role": "user", "content": "hi"}]})
    assert status == 424 and body["error"]["code"] == "ai_model_missing"
