from django.core.management import call_command
from django.core.management.base import BaseCommand

from planner.seed import seed_database


class Command(BaseCommand):
    help = "Wipe every table and reseed the demo data."

    def handle(self, *args, **opts):
        call_command("flush", interactive=False, verbosity=0)
        seed_database()
        self.stdout.write(self.style.SUCCESS("Database reset and reseeded."))
