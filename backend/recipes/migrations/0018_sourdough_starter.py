"""A derived food USDA lacks: sourdough starter at 100% hydration.

Equal weights of all-purpose flour and water, so per 100 g it carries half
of USDA's "Wheat flour, white, all-purpose, enriched, bleached" (FDC values
as imported). The values are written here rather than read from the flour
row so the food exists on a fresh database before USDA data is imported.
"""

from django.db import migrations

NAME = "Sourdough starter (100% hydration)"
SOURCE = "Derived: 50% wheat flour, white, all-purpose (USDA) + 50% water"
PER_100_G = {
    "kcal": 182.0,
    "protein_g": 5.15,
    "carbs_g": 38.15,
    "fat_g": 0.49,
    "fiber_g": 1.35,
    "saturated_fat_g": 0.0775,
    "sugar_g": 0.135,
    "sodium_mg": 1.0,
}


def create(apps, schema_editor):
    Ingredient = apps.get_model("recipes", "Ingredient")
    IngredientNutrition = apps.get_model("recipes", "IngredientNutrition")
    starter, _ = Ingredient.objects.get_or_create(
        name=NAME, defaults={"category": "baking", "processing_status": "matched"}
    )
    IngredientNutrition.objects.update_or_create(
        ingredient=starter,
        source=SOURCE,
        source_id="sourdough-starter-100",
        defaults={**PER_100_G, "serving_size_g": 100.0, "verification_status": "estimated"},
    )


def remove(apps, schema_editor):
    apps.get_model("recipes", "Ingredient").objects.filter(name=NAME).delete()


class Migration(migrations.Migration):
    dependencies = [("recipes", "0017_nutrition_ranges")]
    operations = [migrations.RunPython(create, remove)]
