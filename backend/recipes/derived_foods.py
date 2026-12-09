"""Foods USDA lacks, built from USDA foods it has.

They are created by ``link_ingredients`` before reviewed links are applied,
so a review that names one finds it on a fresh database. They are not in a
migration: a row there would sit in every test database.
"""

from .models import Ingredient, IngredientNutrition

# Sourdough starter at 100% hydration: equal weights of all-purpose flour and
# water, so per 100 g half of USDA's "Wheat flour, white, all-purpose,
# enriched, bleached".
DERIVED_FOODS = (
    {
        "name": "Sourdough starter (100% hydration)",
        "category": "baking",
        "source": "Derived: 50% wheat flour, white, all-purpose (USDA) + 50% water",
        "source_id": "sourdough-starter-100",
        "per_100_g": {
            "kcal": 182.0,
            "protein_g": 5.15,
            "carbs_g": 38.15,
            "fat_g": 0.49,
            "fiber_g": 1.35,
            "saturated_fat_g": 0.0775,
            "sugar_g": 0.135,
            "sodium_mg": 1.0,
        },
    },
)


def ensure_derived_foods():
    """Create or refresh every derived food; returns how many there are."""
    for spec in DERIVED_FOODS:
        food, _ = Ingredient.objects.get_or_create(
            name=spec["name"],
            defaults={"category": spec["category"], "processing_status": "matched"},
        )
        IngredientNutrition.objects.update_or_create(
            ingredient=food,
            source=spec["source"],
            source_id=spec["source_id"],
            defaults={**spec["per_100_g"], "serving_size_g": 100.0, "verification_status": "estimated"},
        )
    return len(DERIVED_FOODS)
