"""Prompt text for the local model. Kept deliberately short and rule-based so small models follow it."""

from __future__ import annotations

from .constants import EVENT_TYPES, TASK_TYPES
from .timeutil import format_local, local_time, now_ms

JSON_ONLY = "Reply with a single JSON object that matches the given schema. No text outside the JSON."

PLAN_RULES = """Rules:
- Use ONLY the free windows listed. Never overlap fixed events. Stay inside the working window.
- Internship tasks go in the "free inside internship shift" windows; everything else goes in the other free windows.
- Order by deadline proximity, then priority, then hours. Do not schedule more hours for a task than it has left.
- Use the task ids exactly as written (T1, T2...). Times are local 24-hour HH:mm; dates are yyyy-MM-dd.
- Focus blocks should be 45 to 90 minutes. Leave short gaps for breaks; do not output break blocks.
- If something does not fit, put it in "unscheduled" with a short reason.
- "reason" is one short sentence."""


def _hm(value) -> str:
    return local_time(value)


def intervals_text(items: list[dict]) -> str:
    return ", ".join(f"{_hm(i['start'])}-{_hm(i['end'])}" for i in items) if items else "none"


def plan_context_text(ctx: dict) -> str:
    s = ctx["settings"]
    lines = [
        f"Now: {format_local(now_ms(), 'EEE yyyy-MM-dd HH:mm')} ({s['timezone']}). Week runs Sunday to Friday; Saturday is the day off.",
        f"Working window: {s['workStart']}-{s['workEnd']}. Break: {s['breakMinutes']} min after every {s['breakEveryMinutes']} min of focus.",
        "",
        "DAYS",
    ]
    for d in ctx["days"]:
        lines.append(f"{d['date']} {d['weekday']}")
        fixed = "; ".join(f"{_hm(f['start'])}-{_hm(f['end'])} {f['title']}" for f in d["fixed"]) if d["fixed"] else "none"
        lines.append(f"  fixed: {fixed}")
        lines.append(f"  free for study/personal tasks: {intervals_text(d['free'])}")
        lines.append(f"  free inside internship shift (internship tasks only): {intervals_text(d['shiftFree'])}")
    lines += ["", "TASKS (id | title | type | due | hours left | priority 1=urgent | status)"]
    for t in ctx["tasks"]:
        left = max(0, t["estimatedHours"] - t["focusedHours"])
        due = format_local(t["dueAt"], "yyyy-MM-dd HH:mm") if t["dueAt"] else "no due date"
        lines.append(f"{ctx['rev'][t['id']]} | {t['title']} | {t['type']} | {due} | {left:g}h | {t['priority']} | {t['status']}")
    return "\n".join(lines)


PLAN_DAY_SYSTEM = f"""You are the planning engine of a student-and-intern routine app. Propose a realistic schedule for ONE day. {JSON_ONLY}
{PLAN_RULES}
"summary" is two sentences explaining the shape of the day."""


def plan_day_user(ctx: dict) -> str:
    return f"{plan_context_text(ctx)}\n\nPlan {ctx['days'][0]['date']}. Only schedule inside the free windows above."


PLAN_WEEK_SYSTEM = f"""You are the planning engine of a student-and-intern routine app. Propose a schedule for the whole week (Sunday to Friday). {JSON_ONLY}
{PLAN_RULES}
Weekly rules:
- Spread large assignments over several days. No last-minute cramming.
- Protect exam preparation time before exams.
- Keep each day's load balanced; leave some slack.
"summary" is two or three sentences about the week's shape."""


def plan_week_user(ctx: dict) -> str:
    return f"{plan_context_text(ctx)}\n\nPlan the days listed above."


REPLAN_SYSTEM = f"""You are the planning engine of a student-and-intern routine app. The user has fallen behind. Re-plan the remaining time. {JSON_ONLY}
{PLAN_RULES}
Re-plan rules:
- Overdue and soonest-due work comes first. Be honest about what cannot fit.
- "changes" lists 2 to 5 short sentences explaining what moved and why.
"summary" is two sentences."""


def replan_user(ctx: dict, overdue: list[str], missed: list[str]) -> str:
    return (
        f"{plan_context_text(ctx)}\n\nOVERDUE: {'; '.join(overdue) if overdue else 'none'}\n"
        f"MISSED BLOCKS TODAY: {'; '.join(missed) if missed else 'none'}\n"
        f"From now ({format_local(now_ms(), 'HH:mm')}) re-plan the days above."
    )


PARSE_TASK_SYSTEM = f"""You turn one natural-language note into a structured task or calendar event for a student who is also an intern. {JSON_ONLY}
- kind is "event" only when the note gives a specific time slot to attend something (class, meeting, lab, exam). Otherwise it is a "task".
- For a task set taskType from: {', '.join(TASK_TYPES)}. eventType must be null.
- For an event set eventType from: {', '.join(EVENT_TYPES)}. taskType must be null.
- Resolve relative dates ("tomorrow", "next Sunday", "Friday") from the current date given. The week runs Sunday to Friday.
- date is yyyy-MM-dd, time and endTime are 24-hour HH:mm (local). For a task, date/time mean the deadline. Use null when unknown.
- estimatedHours is a number or null. priority is 1 (urgent) to 4 (low) or null. courseCode only if the note names a module.
- title is short and clean. notes holds anything left over."""


def parse_task_user(text: str, timezone_name: str) -> str:
    return f"Current date and time: {format_local(now_ms(), 'EEEE yyyy-MM-dd HH:mm')} ({timezone_name}).\nNote: {text}"


BREAKDOWN_SYSTEM = f"""You break a big assignment or ticket into 4 to 8 concrete subtasks, in the order they should be done. {JSON_ONLY}
- Each subtask title is an action starting with a verb, under 12 words.
- estimatedHours per subtask is realistic (0.5 to 6). The total should be close to the task's estimate."""


def breakdown_user(t: dict) -> str:
    due = format_local(t["dueAt"], "yyyy-MM-dd HH:mm") if t["dueAt"] else "none"
    return (
        f"Task: {t['title']}\nType: {t['type']}\nCourse/project: {t['courseName'] or t['project'] or 'n/a'}\n"
        f"Due: {due}\nEstimated total: {t['estimatedHours']:g}h\nDescription: {t['description'] or '(none)'}"
    )


BRIEFING_SYSTEM = f"""You write the morning briefing for a student who also works as an intern. {JSON_ONLY}
- briefing is ONE short paragraph (3 to 4 sentences): what matters today, what is due soon, and what to skip if overloaded.
- priorities has at most 3 items, using task ids exactly as written (T1, T2...) or null. "why" is under 12 words.
- Use only the facts given."""


def chat_system(context: str) -> str:
    return (
        "You are ye, a calm, concise planning assistant for a third-year IT student in Pokhara who is also an intern. "
        "You can read their calendar and tasks below. Answer questions like \"what should I do tonight?\" or "
        "\"am I free Thursday afternoon?\" using only this data. You cannot change anything: if the user wants changes, "
        "tell them to use the plan buttons or the task form. Keep answers short, use local 24-hour times, and say so "
        "when the data does not contain the answer.\n\n" + context
    )


WEEKLY_REVIEW_SYSTEM = f"""You write a short, honest weekly review for a student who also works as an intern. {JSON_ONLY}
- Use only the facts given; never invent numbers.
- headline is one sentence. wins and slipped are short phrases. suggestions has exactly 3 concrete actions for next week."""


def weekly_review_user(f: dict) -> str:
    return (
        f"Week: {f['weekLabel']}\n"
        f"Done: {'; '.join(f['done']) or 'nothing recorded'}\n"
        f"Slipped (due but not done): {'; '.join(f['slipped']) or 'none'}\n"
        f"Hours planned and worked: university {f['hours']['university']:g}h, internship {f['hours']['internship']:g}h, personal {f['hours']['personal']:g}h\n"
        f"Internship log hours: {f['workLogHours']:g}h\n"
        f"Blockers reported: {'; '.join(f['blockers']) or 'none'}\n"
        f"Due next week: {'; '.join(f['nextWeekDue']) or 'nothing yet'}"
    )
