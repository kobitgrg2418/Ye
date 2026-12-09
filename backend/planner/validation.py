"""Request validation with the same friendly messages and dotted issue paths the UI expects.

`Validator` reads typed fields out of a JSON object and records issues instead of raising at the first problem,
so the form can show every error at once. `check_schema` validates AI output against a JSON Schema, which is
also what Ollama receives in its `format` field, so the schema and the validation never drift apart.
"""

from __future__ import annotations

import math
import re
from datetime import datetime
from typing import Any

DATE_KEY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
ISO_UTC = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$")

MISSING = object()


class ValidationFailed(Exception):
    def __init__(self, issues: list[dict]):
        super().__init__("validation failed")
        self.issues = issues


def parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


class Validator:
    def __init__(self, data: Any, issues: list[dict] | None = None, path: tuple = ()):
        self.issues: list[dict] = issues if issues is not None else []
        self.path = path
        self.ok_object = isinstance(data, dict)
        self.data: dict = data if self.ok_object else {}
        if not self.ok_object:
            self.add(None, "Expected an object")

    # -- plumbing ---------------------------------------------------------------------------------
    def add(self, key, message: str, extra_path: tuple = ()) -> None:
        p = self.path + ((key,) if key is not None else ()) + extra_path
        self.issues.append({"path": ".".join(str(x) for x in p), "message": message})

    def child(self, key) -> "Validator":
        return Validator(self.data.get(key), self.issues, self.path + (key,))

    def raw(self, key):
        return self.data.get(key, MISSING)

    def finish(self) -> None:
        if self.issues:
            raise ValidationFailed(self.issues)

    # -- primitives -------------------------------------------------------------------------------
    def string(self, key, *, trim=False, min_len=0, max_len=None, min_msg=None, max_msg=None, bad="Invalid input", nullable=False, default=MISSING):
        v = self.raw(key)
        if v is MISSING and default is not MISSING:
            return default
        if v is None and nullable:
            return None
        if not isinstance(v, str):
            self.add(key, bad)
            return None
        if trim:
            v = v.strip()
        if len(v) < min_len:
            self.add(key, min_msg or f"Enter at least {min_len} character(s)")
            return v
        if max_len is not None and len(v) > max_len:
            self.add(key, max_msg or f"Keep it under {max_len} characters")
            return v
        return v

    def number(self, key, *, minimum=None, maximum=None, integer=False, min_msg=None, max_msg=None, int_msg="Whole numbers only", bad="Enter a number", nullable=False):
        v = self.raw(key)
        if v is None and nullable:
            return None
        if isinstance(v, bool) or not isinstance(v, (int, float)) or (isinstance(v, float) and not math.isfinite(v)):
            self.add(key, bad)
            return None
        if integer and float(v) != int(v):
            self.add(key, int_msg)
            return None
        if minimum is not None and v < minimum:
            self.add(key, min_msg or f"Must be at least {minimum}")
            return v
        if maximum is not None and v > maximum:
            self.add(key, max_msg or f"Must be at most {maximum}")
            return v
        return int(v) if integer else v

    def boolean(self, key, *, bad="Invalid input"):
        v = self.raw(key)
        if not isinstance(v, bool):
            self.add(key, bad)
            return None
        return v

    def enum(self, key, values: list[str], bad="Invalid choice", nullable=False):
        v = self.raw(key)
        if v is None and nullable:
            return None
        if v not in values:
            self.add(key, bad)
            return None
        return v

    def iso(self, key, *, nullable=False, bad="Pick a valid date and time"):
        v = self.raw(key)
        if v is None and nullable:
            return None
        if not isinstance(v, str) or not ISO_UTC.match(v):
            self.add(key, bad)
            return None
        try:
            parse_iso(v)
        except ValueError:
            self.add(key, bad)
            return None
        return v

    def pattern(self, key, regex: re.Pattern, bad: str, nullable=False):
        v = self.raw(key)
        if v is None and nullable:
            return None
        if not isinstance(v, str) or not regex.match(v):
            self.add(key, bad)
            return None
        return v

    def date_key(self, key, nullable=False):
        return self.pattern(key, DATE_KEY, "Use a date like 2026-12-31", nullable)

    def hhmm(self, key, nullable=False):
        return self.pattern(key, HHMM, "Use 24-hour time like 09:30", nullable)

    def array(self, key, *, max_items=None, max_msg=None, bad="Expected a list"):
        v = self.raw(key)
        if not isinstance(v, list):
            self.add(key, bad)
            return []
        if max_items is not None and len(v) > max_items:
            self.add(key, max_msg or f"Up to {max_items} items")
        return v

    def optional_string(self, key, **kw):
        return self.string(key, default=None, **kw) if self.raw(key) is not MISSING else None


def minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


# ----- JSON Schema (subset) -----------------------------------------------------------------------

def _type_ok(value, t: str) -> bool:
    if t == "string":
        return isinstance(value, str)
    if t == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if t == "integer":
        return isinstance(value, int) and not isinstance(value, bool) or (isinstance(value, float) and value.is_integer())
    if t == "boolean":
        return isinstance(value, bool)
    if t == "null":
        return value is None
    if t == "array":
        return isinstance(value, list)
    if t == "object":
        return isinstance(value, dict)
    return True


def check_schema(value, schema: dict, path: str = "") -> list[str]:
    """Return human-readable problems (empty list = valid). Supports the subset the AI schemas use."""
    here = path or "(root)"
    if "anyOf" in schema:
        for option in schema["anyOf"]:
            if not check_schema(value, option, path):
                return []
        return [f"✖ Invalid input\n  → at {here}"]
    t = schema.get("type")
    if t and not _type_ok(value, t):
        return [f"✖ Invalid input: expected {t}\n  → at {here}"]
    problems: list[str] = []
    if "enum" in schema and value not in schema["enum"]:
        problems.append(f"✖ Invalid option: expected one of {', '.join(map(str, schema['enum']))}\n  → at {here}")
    if t == "string" and "pattern" in schema and not re.search(schema["pattern"], value):
        problems.append(f"✖ Invalid format\n  → at {here}")
    if t in ("number", "integer"):
        if "minimum" in schema and value < schema["minimum"]:
            problems.append(f"✖ Too small: expected >= {schema['minimum']}\n  → at {here}")
        if "maximum" in schema and value > schema["maximum"]:
            problems.append(f"✖ Too big: expected <= {schema['maximum']}\n  → at {here}")
    if t == "array":
        if "minItems" in schema and len(value) < schema["minItems"]:
            problems.append(f"✖ Too small: expected at least {schema['minItems']} items\n  → at {here}")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            problems.append(f"✖ Too big: expected at most {schema['maxItems']} items\n  → at {here}")
        for i, item in enumerate(value):
            problems += check_schema(item, schema.get("items", {}), f"{path}[{i}]")
    if t == "object":
        props = schema.get("properties", {})
        for key in schema.get("required", []):
            if key not in value:
                problems.append(f"✖ Invalid input: expected {props.get(key, {}).get('type', 'value')}, received undefined\n  → at {path + '.' if path else ''}{key}")
        for key, sub in props.items():
            if key in value:
                problems += check_schema(value[key], sub, f"{path + '.' if path else ''}{key}")
    return problems
