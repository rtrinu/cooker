"""Small builders for nutrition tests: foods with per-100 g values and measures."""

from .models import Ingredient, IngredientMeasure, IngredientNutrition, Recipe, RecipeIngredient


def food(name, kcal=100.0, protein=0.0, carbs=0.0, fat=0.0, fiber=0.0, measures=()):
    """A USDA-style ingredient with one nutrition record and optional measures.

    ``measures`` are ``(measure, grams)`` pairs for an amount of 1.
    """
    ingredient = Ingredient.objects.create(name=name)
    IngredientNutrition.objects.create(
        ingredient=ingredient,
        kcal=kcal,
        protein_g=protein,
        carbs_g=carbs,
        fat_g=fat,
        fiber_g=fiber,
        serving_size_g=100,
        source="test",
        source_id=name,
        verification_status="verified",
    )
    for sequence, (measure, grams) in enumerate(measures, start=1):
        IngredientMeasure.objects.create(
            ingredient=ingredient, measure=measure, amount=1, gram_weight=grams, sequence=sequence
        )
    return ingredient


def card(name):
    """A card-named ingredient row with no nutrition of its own."""
    return Ingredient.objects.create(name=name)


def recipe(name="Test dish", servings=2, lines=()):
    """A recipe with ``lines`` of ``(ingredient, quantity_text, raw_text)``."""
    dish = Recipe.objects.create(name=name, servings=servings)
    for position, (ingredient, quantity, raw) in enumerate(lines):
        RecipeIngredient.objects.create(
            recipe=dish, ingredient=ingredient, quantity_text=quantity, raw_text=raw, position=position
        )
    return dish
