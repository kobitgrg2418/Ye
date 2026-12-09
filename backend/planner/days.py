from .timeutil import add_days_key, today_key, work_day_keys


def remaining_work_days(today: str | None = None) -> list[str]:
    """Work days still ahead (today included). From Saturday on, it rolls to next week's Sunday..Friday."""
    today = today or today_key()
    keys = [k for k in work_day_keys(today) if k >= today]
    return keys or work_day_keys(add_days_key(today, 1))


def plan_week_days(week_of: str | None = None, today: str | None = None) -> list[str]:
    today = today or today_key()
    if not week_of:
        return remaining_work_days(today)
    return [k for k in work_day_keys(week_of) if k >= today]
