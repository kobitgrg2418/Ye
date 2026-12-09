from django.core.management.base import BaseCommand

from planner.seed import seed_database


class Command(BaseCommand):
    help = "Insert default settings and demo data into an empty database."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Add demo data even if modules already exist.")

    def handle(self, *args, **opts):
        seed_database(force=opts["force"])
        self.stdout.write(self.style.SUCCESS("Database seeded."))
