"""Save a recipe's nutrition ranges and each line's state to the database."""

from collections.abc import Iterable

from .models import NutritionRange, Recipe, RecipeIngredient
from .nutrition_ranges import RecipeRanges, recipe_ranges


def _spans(nutrients):
    return {field: [round(low, 2), round(high, 2)] for field, (low, high) in nutrients.items()}


def store_ranges(recipe: Recipe) -> RecipeRanges:
    """Compute ``recipe``'s ranges and save them with its line states."""
    rows = list(
        recipe.ingredients.select_related("ingredient", "ingredient__link", "ingredient__link__target")
    )
    result = recipe_ranges(
        [(row.ingredient, row.quantity_text, row.raw_text or row.ingredient.name) for row in rows],
        recipe.servings,
        recipe.name,
    )
    usable = result.status != "insufficient"
    serving = result.serving
    NutritionRange.objects.update_or_create(
        recipe=recipe,
        defaults={
            "status": result.status,
            "ranges": {
                "dish": _spans(result.dish),
                "serving": _spans(serving),
                "servings": [round(v, 2) for v in result.servings],
                "servings_estimated": result.servings_estimated,
                "weight_g": [round(v, 1) for v in result.weight_g],
            },
            "kcal_low": round(serving["kcal"][0], 2) if usable else None,
            "kcal_high": round(serving["kcal"][1], 2) if usable else None,
            "protein_low": round(serving["protein_g"][0], 2) if usable else None,
            "protein_high": round(serving["protein_g"][1], 2) if usable else None,
        },
    )
    for row, line in zip(rows, result.lines):
        row.range_state = line.state
        row.range_rule = line.rule[:60]
    RecipeIngredient.objects.bulk_update(rows, ["range_state", "range_rule"])
    return result


def recompute_for_ingredients(ingredient_ids: Iterable[int]) -> int:
    """Re-store ranges for every recipe using any of ``ingredient_ids``."""
    recipes = Recipe.objects.filter(ingredients__ingredient_id__in=list(ingredient_ids)).distinct()
    count = 0
    for recipe in recipes:
        store_ranges(recipe)
        count += 1
    return count
