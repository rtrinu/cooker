"""Give each recipe its picture from the saved photo lists (no network)."""

from django.core.management.base import BaseCommand
from django.db import transaction

from recipes.caching import clears_api_cache
from recipes.dish_photos import DISH_PHOTOS, USDA_PHOTOS, load, photo_for
from recipes.models import Recipe

FIELDS = ["photo_url", "photo_kind", "photo_subject", "photo_credit", "photo_license", "photo_page_url"]


class Command(BaseCommand):
    help = "Set each recipe's photo from data/usda_photos.json and data/dish_photos.json."

    @clears_api_cache
    def handle(self, *args, **options):
        dishes = {k: v for k, v in load(DISH_PHOTOS).items() if not k.startswith("_")}
        usda = load(USDA_PHOTOS)
        changed = []
        kinds = {"recipe": 0, "example": 0, "": 0}
        for recipe in Recipe.objects.only("id", "name", "source", "source_id", *FIELDS).iterator(2000):
            photo = photo_for(recipe, dishes, usda)
            kinds[photo["photo_kind"]] += 1
            if any(getattr(recipe, field) != value for field, value in photo.items()):
                for field, value in photo.items():
                    setattr(recipe, field, value)
                changed.append(recipe)
        with transaction.atomic():
            Recipe.objects.bulk_update(changed, FIELDS, batch_size=1000)
        self.stdout.write(self.style.SUCCESS(
            f"{len(changed)} recipes updated: {kinds['recipe']} with their own photo, "
            f"{kinds['example']} with an example photo, {kinds['']} without"
        ))
