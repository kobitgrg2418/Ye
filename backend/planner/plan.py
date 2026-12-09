from __future__ import annotations

import uuid

from django.db import transaction
from django.utils import timezone

from .constants import event_type_for_task
from .models import AiPlan, Event
from .scheduler import repair_plan
from .timeutil import iso, ms, parse_instant, zoned_to_utc


def proposal_from_ai(kind: str, ai: dict, ctx: dict, changes: list[str] | None = None) -> dict:
    """Turn the model's local-time blocks into a validated, UTC proposal. Nothing is saved here."""
    dates = {d["date"] for d in ctx["days"]}
    title_of = {t["id"]: t["title"] for t in ctx["tasks"]}
    unscheduled: list[dict] = []

    raw: list[dict] = []
    for b in ai["blocks"]:
        task_id = ctx["alias"].get(b["taskId"]) if b["taskId"] else None
        if b["taskId"] and not task_id:
            unscheduled.append({"taskId": None, "title": b["title"], "reason": "The assistant referred to a task that does not exist."})
            continue
        if b["date"] not in dates:
            unscheduled.append({"taskId": task_id, "title": b["title"], "reason": "That block was outside the days being planned."})
            continue
        raw.append({
            "taskId": task_id,
            "title": title_of.get(task_id, b["title"]) if task_id else b["title"],
            "start": ms(zoned_to_utc(b["date"], b["start"])),
            "end": ms(zoned_to_utc(b["date"], b["end"])),
            "kind": b["kind"],
            "reason": b["reason"],
        })

    s = ctx["settings"]
    repaired = repair_plan(
        raw,
        window_for=ctx["windowFor"],
        fixed=ctx["fixedAll"],
        fixed_for_work=ctx["fixedNoShift"],
        work_task_ids=ctx["workTaskIds"],
        known_task_ids=ctx["knownTaskIds"],
        task_budget_minutes=ctx["budget"],
        break_minutes=s["breakMinutes"],
        break_every_minutes=s["breakEveryMinutes"],
        not_before=ctx["notBefore"] or None,
    )

    for u in ai["unscheduled"]:
        task_id = ctx["alias"].get(u["taskId"]) if u["taskId"] else None
        unscheduled.append({"taskId": task_id, "title": title_of.get(task_id, u["title"]) if task_id else u["title"], "reason": u["reason"]})
    unscheduled.extend(repaired["unscheduled"])

    proposal = {
        "kind": kind,
        "summary": ai["summary"],
        "blocks": [
            {"id": str(uuid.uuid4()), "taskId": b["taskId"], "title": b["title"], "start": iso(b["start"]), "end": iso(b["end"]), "kind": b["kind"], "reason": b["reason"]}
            for b in repaired["blocks"]
        ],
        "unscheduled": unscheduled,
        "adjustments": repaired["adjustments"],
    }
    if changes is not None:
        proposal["changes"] = changes
    return proposal


@transaction.atomic
def accept_plan(inp: dict, task_types: dict[str, str]) -> dict:
    """Persist accepted blocks as calendar events and keep the plan for history."""
    plan = AiPlan.objects.create(kind=inp["kind"], summary=inp["summary"], payload=inp["blocks"])
    if inp["kind"] == "replan":
        Event.objects.filter(source="ai", starts_at__gt=timezone.now()).delete()
    for b in inp["blocks"]:
        type_ = "break" if b["kind"] == "break" else event_type_for_task(task_types.get(b["taskId"]) if b["taskId"] else None)
        Event.objects.create(
            title=b["title"], type=type_, starts_at=parse_instant(b["start"]), ends_at=parse_instant(b["end"]),
            notes=b["reason"], task_id=b["taskId"], source="ai", plan_id=plan.id,
        )
    return {"planId": plan.id, "created": len(inp["blocks"])}
