"""Set each Kaggle 64K recipe's cuisine from its category names.

The importer does this for the recipes it writes; run this once for recipes
imported before it did, or after the rules in ``recipes.cuisines`` change.
"""

from collections import Counter

from django.core.management.base import BaseCommand

from recipes.cuisines import cuisine_for_categories
from recipes.kaggle64k import SOURCE
from recipes.models import Recipe
from recipes.caching import clears_api_cache


class Command(BaseCommand):
    help = "Set Kaggle 64K recipes' cuisine from their category names"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="report the counts without writing to the database",
        )

    @clears_api_cache
    def handle(self, *args, **options):
        counts = Counter()
        changed = []
        for recipe in Recipe.objects.filter(source=SOURCE).only("pk", "tags", "cuisine"):
            cuisine = cuisine_for_categories(recipe.tags)
            counts[cuisine or "none"] += 1
            if cuisine != recipe.cuisine:
                recipe.cuisine = cuisine
                changed.append(recipe)
        if not options["dry_run"]:
            Recipe.objects.bulk_update(changed, ["cuisine"], batch_size=500)
        prefix = "dry run: " if options["dry_run"] else ""
        summary = " ".join(f"{name}={count}" for name, count in counts.most_common())
        self.stdout.write(f"{prefix}changed={len(changed)} {summary}")
