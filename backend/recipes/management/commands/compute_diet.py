"""Recompute every recipe's estimated dietary tags from its ingredient lines.

This also rechecks each ingredient list against the directions, since a list
with gaps cannot support a tag.

Importers keep the tags current for the recipes they write. Run this after the
rules in ``recipes.diet`` or ``recipes.completeness`` change, or once after the diet fields were added.
"""

from collections import Counter

from django.core.management.base import BaseCommand
from django.db import transaction

from recipes.diet import DIET_UPDATE_FIELDS, apply_diet, ingredient_lines
from recipes.models import Recipe
from recipes.caching import clears_api_cache

BATCH_SIZE = 500


class Command(BaseCommand):
    help = "Recompute estimated dietary tags for every recipe"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="report the tag counts without writing to the database",
        )

    @clears_api_cache
    def handle(self, *args, **options):
        tags = Counter()
        contains = Counter()
        changed = []
        total = incomplete = 0
        recipes = Recipe.objects.prefetch_related("ingredients__ingredient").order_by("pk")
        for recipe in recipes.iterator(chunk_size=BATCH_SIZE):
            total += 1
            before = [getattr(recipe, field) for field in DIET_UPDATE_FIELDS]
            profile = apply_diet(recipe, ingredient_lines(recipe.ingredients.all()))
            tags.update(profile.tags)
            contains.update(profile.contains)
            incomplete += recipe.ingredients_incomplete
            if [getattr(recipe, field) for field in DIET_UPDATE_FIELDS] != before:
                changed.append(recipe)
            if len(changed) >= BATCH_SIZE and not options["dry_run"]:
                self._save(changed)
                changed = []
        if not options["dry_run"]:
            self._save(changed)

        summary = " ".join(f"{tag}={tags[tag]}" for tag in sorted(tags))
        found = " ".join(f"contains_{item}={contains[item]}" for item in sorted(contains))
        prefix = "dry run: " if options["dry_run"] else ""
        self.stdout.write(
            f"{prefix}recipes={total} incomplete={incomplete} {summary} {found}".rstrip()
        )

    @staticmethod
    def _save(recipes):
        if recipes:
            with transaction.atomic():
                Recipe.objects.bulk_update(recipes, DIET_UPDATE_FIELDS)
