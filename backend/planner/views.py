"""HTTP layer: same routes, JSON shapes and error format the Next.js UI was built against."""

from __future__ import annotations

import functools
import json
import logging

from django.http import HttpResponse, JsonResponse, StreamingHttpResponse
from django.views.decorators.csrf import csrf_exempt

from . import data, prompts, schemas
from .aicontext import build_plan_ctx, is_fixed
from .aifacts import review_facts, snapshot_text
from .constants import FIXED_EVENT_TYPES
from .dashboard import get_dashboard
from .days import plan_week_days, remaining_work_days
from .errors import NotFoundError, RuleError
from .ollama import OllamaError, chat_stream, chat_structured, check_health
from . import importer
from .parse import prefill_from_parsed
from .plan import accept_plan, proposal_from_ai
from .scheduler import find_conflicts
from .timeutil import day_end_utc, day_start_utc, iso, local_time, ms, now_ms, parse_instant, today_key
from .validation import ValidationFailed

log = logging.getLogger("ye")


def ok(payload, status: int = 200) -> JsonResponse:
    return JsonResponse(payload, status=status, safe=False)


def fail(code: str, message: str, status: int, **extra) -> JsonResponse:
    return JsonResponse({"error": {"code": code, "message": message, **extra}}, status=status)


def _flatten(issues: list[dict]) -> dict:
    form_errors: list[str] = []
    field_errors: dict[str, list[str]] = {}
    for i in issues:
        if not i["path"]:
            form_errors.append(i["message"])
        else:
            field_errors.setdefault(i["path"].split(".")[0], []).append(i["message"])
    return {"formErrors": form_errors, "fieldErrors": field_errors}


def api(*methods: str):
    """Allowed methods + consistent JSON errors for validation, not-found, rule and Ollama failures."""

    def deco(fn):
        @functools.wraps(fn)
        def wrapper(request, *args, **kwargs):
            if request.method not in methods:
                return fail("method_not_allowed", f"{request.method} is not allowed here.", 405)
            try:
                return fn(request, *args, **kwargs)
            except ValidationFailed as e:
                return fail("validation_error", "Some fields need attention.", 422, fields=_flatten(e.issues), issues=e.issues)
            except NotFoundError as e:
                return fail("not_found", str(e), 404)
            except RuleError as e:
                issues = [{"path": e.path, "message": str(e)}]
                return fail("validation_error", str(e), 422, fields={"formErrors": [], "fieldErrors": {e.path: [str(e)]}}, issues=issues)
            except OllamaError as e:
                return fail(f"ai_{e.code}", str(e), e.status)
            except json.JSONDecodeError:
                return fail("bad_json", "The request body was not valid JSON.", 400)
            except Exception:  # noqa: BLE001 - last-resort handler, logged below
                log.exception("Unhandled error")
                return fail("internal_error", "Something went wrong on the server.", 500)

        return csrf_exempt(wrapper)

    return deco


def body(request):
    raw = request.body.decode() if request.body else ""
    return json.loads(raw) if raw.strip() else {}


# ---------------------------------------------------------------- settings / dashboard


@api("GET", "PUT")
def settings_view(request):
    if request.method == "GET":
        return ok(data.get_settings())
    return ok(data.save_settings(schemas.parse_settings(body(request))))


@api("GET")
def dashboard_view(request):
    return ok(get_dashboard())


# ---------------------------------------------------------------- tasks


@api("GET", "POST")
def tasks_view(request):
    if request.method == "GET":
        q = request.GET
        return ok({"tasks": data.list_tasks(
            course_id=q.get("courseId"), type=q.get("type"), status=q.get("status"),
            due_from=q.get("dueFrom"), due_to=q.get("dueTo"), q=q.get("q"), open=q.get("open") == "1",
        )})
    return ok(data.save_task(schemas.parse_task(body(request))), 201)


@api("GET", "PUT", "PATCH", "DELETE")
def task_view(request, task_id: str):
    if request.method == "GET":
        return ok(data.get_task(task_id))
    if request.method == "PUT":
        return ok(data.save_task(schemas.parse_task(body(request)), task_id))
    if request.method == "PATCH":
        return ok(data.patch_task(task_id, schemas.parse_task_patch(body(request))))
    data.delete_task(task_id)
    return ok({"ok": True})


@api("PATCH")
def subtask_view(request, subtask_id: str):
    data.toggle_subtask(subtask_id, schemas.parse_subtask_toggle(body(request)))
    return ok({"ok": True})


# ---------------------------------------------------------------- events


@api("GET", "POST")
def events_view(request):
    if request.method == "POST":
        return ok(data.save_event(schemas.parse_event(body(request))), 201)
    frm, to = request.GET.get("from"), request.GET.get("to")
    try:
        if not frm or not to:
            raise ValueError
        parse_instant(frm), parse_instant(to)
    except ValueError:
        return fail("bad_request", "Provide ?from=ISO&to=ISO.", 400)
    occurrences = data.load_occurrences(frm, to)
    fixed = [
        {"id": o["occurrenceId"], "start": ms(o["start"]), "end": ms(o["end"])}
        for o in occurrences if o["type"] in FIXED_EVENT_TYPES and o["type"] != "internship_shift"
    ]
    return ok({"occurrences": occurrences, "conflicts": find_conflicts(fixed)})


@api("PATCH", "DELETE")
def event_view(request, event_id: str):
    if request.method == "DELETE":
        data.delete_event(event_id)
        return ok({"ok": True})
    raw = body(request)
    if isinstance(raw, dict) and "title" in raw:
        return ok(data.save_event(schemas.parse_event(raw), event_id))
    move = schemas.parse_event_move(raw)
    return ok(data.move_event(event_id, move["startsAt"], move["endsAt"]))


# ---------------------------------------------------------------- courses, assessments, work logs


@api("GET", "POST")
def courses_view(request):
    if request.method == "GET":
        return ok({"courses": data.list_courses()})
    return ok(data.save_course(schemas.parse_course(body(request))), 201)


@api("PUT", "DELETE")
def course_view(request, course_id: str):
    if request.method == "DELETE":
        data.delete_course(course_id)
        return ok({"ok": True})
    return ok(data.save_course(schemas.parse_course(body(request)), course_id))


@api("POST")
def assessments_view(request):
    return ok(data.save_assessment(schemas.parse_assessment(body(request))), 201)


@api("PUT", "DELETE")
def assessment_view(request, assessment_id: str):
    if request.method == "DELETE":
        data.delete_assessment(assessment_id)
        return ok({"ok": True})
    return ok(data.save_assessment(schemas.parse_assessment(body(request)), assessment_id))


@api("GET", "POST")
def worklogs_view(request):
    if request.method == "GET":
        return ok({"logs": data.list_work_logs(request.GET.get("from"), request.GET.get("to"))})
    return ok(data.upsert_work_log(schemas.parse_worklog(body(request))), 201)


@api("DELETE")
def worklog_view(request, log_id: str):
    data.delete_work_log(log_id)
    return ok({"ok": True})


# ---------------------------------------------------------------- AI


@api("GET")
def ai_health_view(request):
    return ok(check_health(data.get_settings()["model"]))


@api("POST")
def plan_day_view(request):
    date = schemas.parse_plan_day_request(body(request))
    ctx = build_plan_ctx([date or today_key()])
    ai = chat_structured(system=prompts.PLAN_DAY_SYSTEM, user=prompts.plan_day_user(ctx), schema=schemas.AI_PLAN, model=ctx["settings"]["model"])
    return ok(proposal_from_ai("day", ai, ctx))


@api("POST")
def plan_week_view(request):
    days = plan_week_days(schemas.parse_plan_week_request(body(request)))
    if not days:
        return fail("nothing_to_plan", "That week is already over.", 422)
    ctx = build_plan_ctx(days)
    ai = chat_structured(system=prompts.PLAN_WEEK_SYSTEM, user=prompts.plan_week_user(ctx), schema=schemas.AI_PLAN, model=ctx["settings"]["model"])
    return ok(proposal_from_ai("week", ai, ctx))


@api("POST")
def replan_view(request):
    schemas.parse_replan_request(body(request))
    today = today_key()
    ctx = build_plan_ctx(remaining_work_days(today), replan=True)
    now = now_ms()
    overdue = [f"{ctx['rev'].get(t['id'], '-')} {t['title']}" for t in data.list_tasks(open=True) if t["dueAt"] and ms(t["dueAt"]) < now]
    missed = [
        f"{local_time(o['start'])}-{local_time(o['end'])} {o['title']}"
        for o in data.load_occurrences(iso(day_start_utc(today)), iso(day_end_utc(today)))
        if not is_fixed(o["type"]) and o["type"] != "break" and ms(o["end"]) < now
    ]
    ai = chat_structured(system=prompts.REPLAN_SYSTEM, user=prompts.replan_user(ctx, overdue, missed), schema=schemas.AI_REPLAN, model=ctx["settings"]["model"])
    return ok(proposal_from_ai("replan", ai, ctx, ai["changes"]))


@api("POST")
def parse_task_view(request):
    text = schemas.parse_text_request(body(request))
    settings = data.get_settings()
    parsed = chat_structured(system=prompts.PARSE_TASK_SYSTEM, user=prompts.parse_task_user(text, settings["timezone"]), schema=schemas.AI_PARSED, model=settings["model"])
    return ok({"parsed": parsed, "prefill": prefill_from_parsed(parsed, data.list_courses())})


@api("POST")
def breakdown_view(request):
    task_id = schemas.parse_breakdown_request(body(request))
    task = data.get_task(task_id)
    result = chat_structured(system=prompts.BREAKDOWN_SYSTEM, user=prompts.breakdown_user(task), schema=schemas.AI_BREAKDOWN, model=data.get_settings()["model"])

    def clamp(n: float) -> float:
        return min(40, max(0.25, round(n * 4) / 4))

    return ok({"taskId": task_id, "subtasks": [{"title": s["title"].strip(), "done": False, "estimatedHours": clamp(s["estimatedHours"])} for s in result["subtasks"]]})


_briefing_cache: dict[str, dict] = {}


@api("GET")
def briefing_view(request):
    settings = data.get_settings()
    text, alias = snapshot_text()
    key = f"{iso(now_ms())[:13]}|{len(text)}|{text[-200:]}"
    refresh = request.GET.get("refresh") == "1"
    hit = _briefing_cache.get(key)
    if hit and not refresh:
        return ok({**hit, "cached": True})
    out = chat_structured(system=prompts.BRIEFING_SYSTEM, user=text, schema=schemas.AI_BRIEFING, model=settings["model"])
    result = {"briefing": out["briefing"], "priorities": [{**p, "taskId": alias.get(p["taskId"]) if p["taskId"] else None} for p in out["priorities"]]}
    _briefing_cache[key] = result
    return ok({**result, "cached": False})


@api("GET", "POST")
def weekly_review_view(request):
    if request.method == "GET":
        return ok({"facts": review_facts(request.GET.get("weekOf") or None)})
    facts = review_facts(schemas.parse_review_request(body(request)))
    review = chat_structured(system=prompts.WEEKLY_REVIEW_SYSTEM, user=prompts.weekly_review_user(facts), schema=schemas.AI_REVIEW, model=data.get_settings()["model"], temperature=0.3)
    return ok({"facts": facts, "review": review})


@api("POST")
def chat_view(request):
    messages = schemas.parse_chat_request(body(request))
    text, _ = snapshot_text()
    stream = chat_stream([{"role": "system", "content": prompts.chat_system(text)}, *messages], model=data.get_settings()["model"])
    # Pull the first chunk before answering so connection/model errors keep a proper HTTP status.
    first = next(stream, None)

    def generate():
        try:
            if first is not None:
                yield first
            yield from stream
        except OllamaError as e:
            yield f"\n\n[The answer was cut off: {e}]"
        finally:
            stream.close()

    response = StreamingHttpResponse(generate(), content_type="text/plain; charset=utf-8")
    response["Cache-Control"] = "no-store"
    response["X-Accel-Buffering"] = "no"
    return response


@api("POST")
def accept_plan_view(request):
    """The only place AI proposals become real calendar events, and only after the user confirmed."""
    inp = schemas.parse_accept_plan(body(request))
    types = {t["id"]: t["type"] for t in data.list_tasks()}
    return ok(accept_plan(inp, types), 201)


# ---------------------------------------------------------------- bulk import


@api("POST")
def import_view(request, kind: str):
    if kind not in importer.KINDS:
        raise NotFoundError("Unknown import type")
    b = body(request)
    if not isinstance(b, dict):
        raise RuleError("Expected an object.", "content")
    fmt = "json" if b.get("format") == "json" else "csv"
    content = b.get("content")
    if not isinstance(content, str):
        raise RuleError("Choose a file or paste some data.", "content")
    return ok(importer.run_import(kind, fmt, content, dry_run=bool(b.get("dryRun")), only_if_all_valid=bool(b.get("onlyIfAllValid"))))


@api("GET")
def import_template_view(request, kind: str):
    if kind not in importer.KINDS:
        raise NotFoundError("Unknown import type")
    res = HttpResponse(importer.template_csv(kind), content_type="text/csv; charset=utf-8")
    res["Content-Disposition"] = f'attachment; filename="ye-{kind}-template.csv"'
    return res
