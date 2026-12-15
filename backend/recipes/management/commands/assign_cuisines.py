"""Set recipes' cuisine from their category names, or failing that their title.

Kaggle 64K recipes take their cuisine from category names ("Mexican Main
Dishes"); a recipe of any collection with no cuisine then gets one guessed
from its title ("Chicken Tikka Masala"). The importers do the same for the
recipes they write; run this after the rules in ``recipes.cuisines`` change.
A cuisine an importer read from its source tags is never replaced.
"""

from collections import Counter

from django.core.management.base import BaseCommand

from recipes.cuisines import cuisine_for_categories, cuisine_for_title
from recipes.kaggle64k import SOURCE
from recipes.models import Recipe
from recipes.caching import clears_api_cache


class Command(BaseCommand):
    help = "Set recipes' cuisine from category names, or guess it from the title"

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
        for recipe in Recipe.objects.only("pk", "source", "name", "tags", "cuisine"):
            if recipe.source == SOURCE:
                cuisine = cuisine_for_categories(recipe.tags) or cuisine_for_title(recipe.name)
            else:
                cuisine = recipe.cuisine or cuisine_for_title(recipe.name)
            counts[cuisine or "none"] += 1
            if cuisine != recipe.cuisine:
                recipe.cuisine = cuisine
                changed.append(recipe)
        if not options["dry_run"]:
            Recipe.objects.bulk_update(changed, ["cuisine"], batch_size=500)
        prefix = "dry run: " if options["dry_run"] else ""
        summary = " ".join(f"{name}={count}" for name, count in counts.most_common())
        self.stdout.write(f"{prefix}changed={len(changed)} {summary}")
