"""Propose a USDA food for every ingredient recipes use.

Derived foods (``derived_foods.py``) are created first, then amounts the
owner entered (``data/entered_amounts.json``) and reviewed links from
``data/reviewed_links.json`` are applied, so a fresh
database starts from the owner's decisions. Links a person decided on are
never overwritten; ``auto`` links are re-ranked each run.
"""

from collections import Counter

from django.core.management.base import BaseCommand
from django.db import transaction

from recipes.derived_foods import ensure_derived_foods
from recipes.entered_amounts import apply_entered_amounts
from recipes.links import import_reviewed, link_ingredient
from recipes.matching import IngredientIndex
from recipes.models import Ingredient


class Command(BaseCommand):
    help = "Create or refresh ingredient -> USDA links for every used ingredient"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="roll back at the end")

    def handle(self, *args, **options):
        with transaction.atomic():
            ensure_derived_foods()
            filled, missing = apply_entered_amounts()
            for warning in missing:
                self.stderr.write(f"entered_amounts.json: {warning}")
            if filled:
                self.stdout.write(f"filled {filled} entered amounts")
            applied, warnings = import_reviewed()
            for warning in warnings:
                self.stderr.write(f"reviewed_links.json: {warning}")
            index = IngredientIndex()
            used = Ingredient.objects.filter(recipeingredient__isnull=False).distinct().order_by("name")
            counts = Counter()
            for ingredient in used:
                counts[link_ingredient(ingredient, index).status] += 1
            self.stdout.write(
                f"applied {applied} reviewed links; "
                + ", ".join(f"{status} {count}" for status, count in sorted(counts.items()))
            )
            if options["dry_run"]:
                transaction.set_rollback(True)
                self.stdout.write("dry run: rolled back")
