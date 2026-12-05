"""Check the launch gate for nutrition ranges; exits 1 when any part fails.

It only reports. Switching ``NUTRITION_RANGES_LIVE`` on stays a person's call.
"""

from django.core.management.base import BaseCommand, CommandError

from recipes.models import NutritionReference
from recipes.review import (
    MAX_MEDIAN_WIDTH,
    MIN_COVERAGE,
    MIN_INSIDE,
    range_accuracy,
    review_progress,
)


class Command(BaseCommand):
    help = "Report whether reviewed coverage and accuracy pass the launch gate"

    def handle(self, *args, **options):
        progress = review_progress()
        accuracy = range_accuracy(NutritionReference.objects.all())
        checks = (
            ("coverage", progress["kcal_share"], MIN_COVERAGE, ">="),
            ("inside", accuracy["inside_share"], MIN_INSIDE, ">="),
            ("median width", accuracy["median_width"], MAX_MEDIAN_WIDTH, "<="),
        )
        failed = []
        for name, value, limit, op in checks:
            ok = value >= limit if op == ">=" else value <= limit
            shown = op if ok else ("<" if op == ">=" else ">")
            self.stdout.write(f"{name} {value:.0%} {shown} {limit:.0%}: {'pass' if ok else 'FAIL'}")
            if not ok:
                failed.append(name)
        self.stdout.write(
            f"reviewed {progress['reviewed']} of {progress['total']} names; "
            f"{accuracy['inside']} of {accuracy['checked']} printed panels inside our range"
        )
        if failed:
            raise CommandError("launch gate failed: " + ", ".join(failed))
