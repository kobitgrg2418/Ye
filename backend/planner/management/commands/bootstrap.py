from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

from planner.seed import seed_database


class Command(BaseCommand):
    help = "Create the data folder, apply migrations and (unless AUTO_SEED=false) seed an empty database."

    def handle(self, *args, **opts):
        from pathlib import Path

        db = settings.DATABASES["default"]
        if db["ENGINE"].endswith("sqlite3"):
            Path(db["NAME"]).parent.mkdir(parents=True, exist_ok=True)
        call_command("migrate", interactive=False, verbosity=0)
        if settings.AUTO_SEED:
            seed_database()
        self._ensure_admin()
        self.stdout.write("Backend ready.")

    def _ensure_admin(self):
        """Local convenience: in DEBUG, create admin/admin once so /admin works out of the box."""
        import os

        from django.contrib.auth import get_user_model

        User = get_user_model()
        if not settings.DEBUG or User.objects.filter(is_superuser=True).exists():
            return
        name = os.environ.get("DJANGO_ADMIN_USER", "admin")
        User.objects.create_superuser(name, "", os.environ.get("DJANGO_ADMIN_PASSWORD", "admin"))
        self.stdout.write(f"Created local admin user '{name}' (change the password before sharing this machine).")
