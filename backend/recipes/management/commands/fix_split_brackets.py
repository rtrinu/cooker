"""Repair recipe lines whose opening bracket was lost on import.

Some source lines read ``1 (8 ounce) package cream cheese`` but arrived as
``1 8 ounce) package cream cheese``: the importer took everything after the
stray ``)`` as the food, so the catalogue gained rows such as ``) butter``
and ``) salmon filets`` with no nutrition, and the Finder showed them as
things to buy. This command puts the bracket back in the line, matches the
food again, and removes the broken rows. Run ``recompute_nutrition`` after.
"""

import re

from django.core.management.base import BaseCommand
from django.db import transaction

from recipes.caching import clears_api_cache
from recipes.matching import IngredientIndex
from recipes.models import Ingredient, RecipeIngredient
from recipes.recipe_import import normalize_name

BROKEN = re.compile(r"^\s*\)")
SPLIT = re.compile(r"^(?P<amount>[^()]*?)\s*\)\s*,?\s*(?P<food>.*)$")
NUMBER = re.compile(r"^[\d./½¼¾⅓⅔]+$")
# The package a food comes in, which names no food: "can corn" is corn.
CONTAINER = re.compile(
    r"^(?:cans?|packages?|packets?|packe|jars?|tins?|jugs?|bottles?|"
    r"containers?|wheels?|boxes|box|bags?)\s+",
    re.IGNORECASE,
)


def repaired_line(raw_text):
    """``(raw text, food)`` with the bracket restored, or None."""
    found = SPLIT.match(raw_text or "")
    if not found or not found["food"]:
        # "1 (12-count) package) Hawaiian rolls": only the extra bracket goes.
        text = raw_text or ""
        if text.count(")") > text.count("("):
            head, _, tail = text.rpartition(")")
            return " ".join(f"{head} {tail}".split()), tail.strip()
        return None
    amount, food = found["amount"].split(), found["food"].strip()
    # "4 8 ounce) salmon" is four 8-ounce fillets; "14 ounce) pineapple"
    # is one amount, so its bracket only goes.
    if len(amount) >= 3 and NUMBER.match(amount[0]) and NUMBER.match(amount[1]):
        text = f"{amount[0]} ({' '.join(amount[1:])}) {food}"
    else:
        text = " ".join(amount + [food])
    return text, food


def food_part(name):
    return normalize_name(CONTAINER.sub("", re.sub(r"^[\s),]+", "", name)))


class Command(BaseCommand):
    help = "Repair ingredient rows named after a lost opening bracket"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    @clears_api_cache
    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        broken = [i for i in Ingredient.objects.all() if BROKEN.match(i.name)]
        if not broken:
            self.stdout.write("No broken ingredient rows.")
            return
        index = IngredientIndex(
            Ingredient.objects.exclude(pk__in=[i.pk for i in broken]).prefetch_related(
                "nutrition"
            )
        )
        with transaction.atomic():
            for ingredient in broken:
                for line in RecipeIngredient.objects.filter(ingredient=ingredient):
                    repaired = repaired_line(line.raw_text)
                    food = repaired[1] if repaired else food_part(ingredient.name)
                    match = index.match(food_part(food))
                    if match is not None:
                        target = match.ingredient
                    else:
                        target, _ = Ingredient.objects.get_or_create(name=food_part(food))
                    self.stdout.write(
                        f"{line.raw_text!r} -> {repaired[0] if repaired else line.raw_text!r}"
                        f" : {target.name}"
                    )
                    if repaired:
                        line.raw_text = repaired[0]
                    line.ingredient = target
                    line.save(update_fields=["raw_text", "ingredient"])
                if not RecipeIngredient.objects.filter(ingredient=ingredient).exists():
                    ingredient.delete()
            if dry_run:
                transaction.set_rollback(True)
        self.stdout.write(f"{'Would repair' if dry_run else 'Repaired'} {len(broken)} rows.")
