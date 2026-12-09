"""Time helpers. Everything is stored in UTC; the app timezone decides what a "day" is.

Day keys are 'yyyy-MM-dd' strings of the *local* calendar day. Weekdays are 0 = Sunday ... 6 = Saturday.
The week runs Sunday to Friday; Saturday is the day off.
"""

from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from django.conf import settings

MINUTE = 60_000
HOUR = 3_600_000
DAY = 86_400_000

UTC = timezone.utc


def tz() -> ZoneInfo:
    return ZoneInfo(settings.APP_TIMEZONE)


def parse_instant(value) -> datetime:
    """datetime, ISO string (Z or offset) or epoch milliseconds -> aware UTC datetime."""
    if isinstance(value, datetime):
        d = value
    elif isinstance(value, (int, float)):
        return datetime.fromtimestamp(value / 1000, tz=UTC)
    else:
        d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if d.tzinfo is None:
        d = d.replace(tzinfo=UTC)
    return d.astimezone(UTC)


def ms(value) -> int:
    return int(round(parse_instant(value).timestamp() * 1000))


def iso(value) -> str | None:
    """UTC ISO with milliseconds and a Z, the same shape JavaScript's toISOString() produces."""
    if value is None:
        return None
    d = parse_instant(value)
    return d.strftime("%Y-%m-%dT%H:%M:%S.") + f"{d.microsecond // 1000:03d}Z"


def now_ms() -> int:
    return int(datetime.now(tz=UTC).timestamp() * 1000)


def local(value) -> datetime:
    return parse_instant(value).astimezone(tz())


def local_date_key(value) -> str:
    return local(value).strftime("%Y-%m-%d")


def local_time(value) -> str:
    return local(value).strftime("%H:%M")


_TOKEN = re.compile(r"EEEE|EEE|yyyy|MMM|MM|dd|HH|mm|d")


def format_local(value, pattern: str) -> str:
    """A small date-fns style formatter: EEEE EEE yyyy MMM MM dd d HH mm."""
    d = local(value)

    def sub(m: re.Match) -> str:
        t = m.group(0)
        return {
            "EEEE": d.strftime("%A"),
            "EEE": d.strftime("%a"),
            "yyyy": f"{d.year:04d}",
            "MMM": d.strftime("%b"),
            "MM": f"{d.month:02d}",
            "dd": f"{d.day:02d}",
            "d": str(d.day),
            "HH": f"{d.hour:02d}",
            "mm": f"{d.minute:02d}",
        }[t]

    return _TOKEN.sub(sub, pattern)


def minutes_of_day(value) -> int:
    h, m = local_time(value).split(":")
    return int(h) * 60 + int(m)


def zoned_to_utc(date_key: str, hhmm: str) -> datetime:
    """A local calendar day + HH:mm -> UTC instant."""
    y, mo, d = (int(x) for x in date_key.split("-"))
    h, mi = (int(x) for x in hhmm.split(":"))
    return datetime(y, mo, d, h, mi, tzinfo=tz()).astimezone(UTC)


def day_start_utc(date_key: str) -> datetime:
    return zoned_to_utc(date_key, "00:00")


def day_end_utc(date_key: str) -> datetime:
    """Start of the next local day (exclusive end)."""
    return day_start_utc(add_days_key(date_key, 1))


def end_of_day_utc(date_key: str) -> datetime:
    return day_end_utc(date_key) - timedelta(milliseconds=1)


def _key_to_date(key: str) -> date:
    return date.fromisoformat(key)


def add_days_key(key: str, n: int) -> str:
    return (_key_to_date(key) + timedelta(days=n)).isoformat()


def weekday_of_key(key: str) -> int:
    return (_key_to_date(key).weekday() + 1) % 7


def week_start_key(key: str) -> str:
    return add_days_key(key, -weekday_of_key(key))


def week_keys(key: str) -> list[str]:
    s = week_start_key(key)
    return [add_days_key(s, i) for i in range(7)]


def work_day_keys(key: str) -> list[str]:
    """Sunday..Friday."""
    return week_keys(key)[:6]


def today_key() -> str:
    return local_date_key(datetime.now(tz=UTC))


def hhmm_to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def relative_due(value, now: datetime | None = None) -> dict:
    due = parse_instant(value)
    now = parse_instant(now) if now else datetime.now(tz=UTC)
    diff_h = (due - now).total_seconds() / 3600
    if diff_h < 0:
        return {"label": "Overdue", "level": "overdue"}
    if local_date_key(due) == local_date_key(now):
        return {"label": f"Today {local_time(due)}", "level": "today"}
    if diff_h < 48:
        return {"label": f"Tomorrow {local_time(due)}", "level": "soon"}
    return {"label": format_local(due, "EEE d MMM"), "level": "later"}
