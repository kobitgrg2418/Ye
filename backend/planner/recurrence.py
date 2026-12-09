"""Expand events into concrete occurrences. Recurring events keep their local time of day."""

from __future__ import annotations

from .timeutil import add_days_key, iso, local_date_key, local_time, ms, weekday_of_key, zoned_to_utc


def expand_events(events: list[dict], from_iso: str, to_iso: str) -> list[dict]:
    """`events` are dicts with id, startsAt, endsAt, recurrenceType, recurrenceDays, recurrenceUntil.

    Returns copies with occurrenceId, start, end and recurring added, sorted by start.
    """
    frm, to = ms(from_iso), ms(to_iso)
    out: list[dict] = []

    for ev in events:
        start, end = ms(ev["startsAt"]), ms(ev["endsAt"])
        duration = end - start

        if ev["recurrenceType"] not in ("daily", "weekly"):
            if start < to and end > frm:
                out.append({**ev, "occurrenceId": f"{ev['id']}@{ev['startsAt']}", "start": ev["startsAt"], "end": ev["endsAt"], "recurring": False})
            continue

        master_key = local_date_key(start)
        master_time = local_time(start)
        until = ms(ev["recurrenceUntil"]) if ev.get("recurrenceUntil") else float("inf")
        days = set(ev.get("recurrenceDays") or [])

        # Start one day early so overnight occurrences that spill into the range are found.
        key = add_days_key(local_date_key(frm), -1)
        last_key = local_date_key(to)
        if key < master_key:
            key = master_key

        while key <= last_key:
            if ev["recurrenceType"] == "weekly" and weekday_of_key(key) not in days:
                key = add_days_key(key, 1)
                continue
            occ_start = ms(zoned_to_utc(key, master_time))
            if occ_start > until:
                break
            occ_end = occ_start + duration
            if occ_start < to and occ_end > frm:
                s = iso(occ_start)
                out.append({**ev, "occurrenceId": f"{ev['id']}@{s}", "start": s, "end": iso(occ_end), "recurring": True})
            key = add_days_key(key, 1)

    return sorted(out, key=lambda o: ms(o["start"]))
