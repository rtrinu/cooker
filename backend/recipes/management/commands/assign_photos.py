"""Give each recipe its picture from the saved photo lists (no network).

USDA recipes get their own photo. Every other recipe gets a different
example photo of its dish, never one another recipe already has (see
``recipes.dish_photos.plan``), or none.
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from recipes.caching import clears_api_cache
from recipes.dish_photos import (
    BLANK,
    DISH_POOLS,
    PHOTO_FILES,
    USDA_PHOTOS,
    example_photo,
    load,
    load_dishes,
    plan,
    usda_photo,
)
from recipes.models import Recipe

FIELDS = list(BLANK)


class Command(BaseCommand):
    help = "Set each recipe's photo from the saved photo lists."

    @clears_api_cache
    def handle(self, *args, **options):
        dishes = load_dishes()
        pools = load(DISH_POOLS)
        files = load(PHOTO_FILES)
        usda = load(USDA_PHOTOS)

        recipes = list(Recipe.objects.order_by("id").only("id", "name", "source", "source_id", *FIELDS))
        chosen = plan(
            [(r.id, r.name) for r in recipes if r.source != "usda-team-nutrition"],
            dishes,
            pools,
            usable=set(files),
        )
        changed = []
        kinds = {"recipe": 0, "example": 0, "": 0}
        for recipe in recipes:
            photo = usda_photo(recipe, usda)
            if photo is None and recipe.id in chosen:
                article, name = chosen[recipe.id]
                photo = example_photo(article, files[name])
            photo = photo or BLANK
            kinds[photo["photo_kind"]] += 1
            if any(getattr(recipe, field) != value for field, value in photo.items()):
                for field, value in photo.items():
                    setattr(recipe, field, value)
                changed.append(recipe)
        with transaction.atomic():
            Recipe.objects.bulk_update(changed, FIELDS, batch_size=1000)
        urls = [r.photo_url for r in recipes if r.photo_url]
        self.stdout.write(self.style.SUCCESS(
            f"{len(changed)} recipes updated: {kinds['recipe']} with their own photo, "
            f"{kinds['example']} with an example photo, {kinds['']} without; "
            f"{len(urls) - len(set(urls))} repeated photos"
        ))
