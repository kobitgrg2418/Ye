"""Django settings for the ye backend (JSON API only; the UI is the Next.js app)."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BASE_DIR.parent


def _load_env_file(path: Path) -> None:
    """Read KEY=VALUE lines from the repo's .env.local so one file configures both halves."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_env_file(REPO_DIR / ".env.local")

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-secret-change-me")
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = [h for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",") if h]

INSTALLED_APPS = [
    "jazzmin",  # themed admin; must come before django.contrib.admin
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "planner",
]

# The JSON API under /api is single-user, cookie-less and reached only through the Next.js proxy, so its views are
# CSRF-exempt. The admin (/admin) uses normal sessions and CSRF. Do not expose this server publicly without auth.
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

JAZZMIN_SETTINGS = {
    "site_title": "ye admin",
    "site_header": "ye",
    "site_brand": "ye",
    "welcome_sign": "ye · routine data",
    "copyright": "ye",
    "search_model": ["planner.Task", "planner.Course"],
    "topmenu_links": [{"name": "Open app", "url": "http://localhost:3000", "new_window": True}],
    "show_ui_builder": False,
    "icons": {
        "auth.user": "fas fa-user",
        "planner.Course": "fas fa-book",
        "planner.Assessment": "fas fa-clipboard-check",
        "planner.Event": "fas fa-calendar-alt",
        "planner.Task": "fas fa-tasks",
        "planner.Subtask": "fas fa-list",
        "planner.WorkLog": "fas fa-briefcase",
        "planner.AiPlan": "fas fa-robot",
        "planner.Settings": "fas fa-cog",
    },
    "order_with_respect_to": ["planner.Task", "planner.Event", "planner.Course", "planner.Assessment", "planner.WorkLog", "planner.Settings", "planner.AiPlan"],
}
JAZZMIN_UI_TWEAKS = {"theme": "flatly", "dark_mode_theme": "darkly", "navbar": "navbar-dark", "sidebar": "sidebar-dark-success", "accent": "accent-success", "brand_colour": "navbar-success"}

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

def _database() -> dict:
    """PostgreSQL when DATABASE_URL is set (postgres://user:password@host:5432/dbname), otherwise a local SQLite file."""
    from urllib.parse import parse_qs, unquote, urlparse

    url = os.environ.get("DATABASE_URL", "").strip()
    if url.startswith(("postgres://", "postgresql://")):
        u = urlparse(url)
        cfg = {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": unquote(u.path.lstrip("/")),
            "USER": unquote(u.username or ""),
            "PASSWORD": unquote(u.password or ""),
            "HOST": u.hostname or "localhost",
            "PORT": str(u.port or 5432),
            "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        }
        sslmode = parse_qs(u.query).get("sslmode", [None])[0]
        if sslmode:
            cfg["OPTIONS"] = {"sslmode": sslmode}
        return cfg
    return {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": os.environ.get("DJANGO_DB_PATH", str(REPO_DIR / "data" / "routine.sqlite3")),
    }


DATABASES = {"default": _database()}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Bulk imports send whole files as JSON.
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
IMPORT_MAX_ROWS = int(os.environ.get("IMPORT_MAX_ROWS", "20000"))

APP_TIMEZONE = os.environ.get("APP_TIMEZONE", "Asia/Kathmandu")
TIME_ZONE = APP_TIMEZONE
USE_TZ = True
APPEND_SLASH = False

OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.1:8b")
AUTO_SEED = os.environ.get("AUTO_SEED", "true").lower() != "false"
