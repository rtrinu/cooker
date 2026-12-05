"""Write the links a person reviewed to ``data/reviewed_links.json``.

Commit that file so the reviews survive a fresh database: ``link_ingredients``
applies it before proposing anything.
"""

from django.core.management.base import BaseCommand

from recipes.links import REVIEWED_LINKS, export_reviewed


class Command(BaseCommand):
    help = "Export reviewed ingredient links to data/reviewed_links.json"

    def handle(self, *args, **options):
        count = export_reviewed(REVIEWED_LINKS)
        self.stdout.write(f"wrote {count} reviewed links to {REVIEWED_LINKS}")
