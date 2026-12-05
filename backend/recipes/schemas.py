from datetime import date, datetime

from django.conf import settings
from ninja import Schema

from .models import NutritionRange

from .nutrition_filters import nutrition_flags, nutrition_tier


class IngredientOut(Schema):
    id: int
    name: str
    category: str
    processing_status: str


class IngredientMeasureOut(Schema):
    id: int
    measure: str
    source_label: str
    amount: float
    gram_weight: float
    sequence: int
    measurement_system: str
    preparation_state: str
    conversion_source: str
    confidence: float | None = None


class IngredientNutritionOut(Schema):
    id: int
    kcal: float | None = None
    protein_g: float | None = None
    carbs_g: float | None = None
    fat_g: float | None = None
    fiber_g: float | None = None
    saturated_fat_g: float | None = None
    sugar_g: float | None = None
    sodium_mg: float | None = None
    serving_size_g: float
    source: str
    source_id: str
    publication_date: date | None = None
    confidence: float | None = None
    verification_status: str
    retrieved_at: datetime | None = None
    license: str
    attribution: str


class IngredientDetailOut(IngredientOut):
    aliases: list[str]
    processing_error: str
    processed_at: datetime | None = None
    measures: list[IngredientMeasureOut]
    nutrition: list[IngredientNutritionOut]


class RecipeIngredientOut(Schema):
    id: int
    ingredient: IngredientOut
    quantity_text: str
    raw_text: str
    position: int
    # The line's resolved mass and how it was obtained. ``grams`` is null when
    # the amount could not be converted; the method and detail explain why.
    grams: float | None = None
    grams_method: str = ""
    grams_detail: str = ""
    grams_confidence: float | None = None
    # How the range engine treated the line and the rule it used.
    range_state: str = ""
    range_rule: str = ""


class NutritionOut(Schema):
    kcal: float
    protein_g: float
    carbs_g: float
    fat_g: float
    fiber_g: float
    method: str
    lines_used: int = 0
    lines_total: int = 0
    weight_g: float = 0
    confidence: float | None = None
    warnings: list[str] = []


class NutritionRangesOut(Schema):
    # Whether these ranges are the published figures yet (NUTRITION_RANGES_LIVE).
    live: bool
    status: str
    dish: dict[str, list[float]]
    serving: dict[str, list[float]]
    servings: list[float]
    servings_estimated: bool


def nutrition_ranges_for(recipe):
    """``NutritionRangesOut`` data for ``recipe``, or None before any run."""
    try:
        row = recipe.nutrition_range
    except NutritionRange.DoesNotExist:
        return None
    ranges = row.ranges or {}
    return {
        "live": bool(settings.NUTRITION_RANGES_LIVE),
        "status": row.status,
        "dish": ranges.get("dish", {}),
        "serving": ranges.get("serving", {}),
        "servings": ranges.get("servings", []),
        "servings_estimated": bool(ranges.get("servings_estimated")),
    }


class RecipeListOut(Schema):
    id: int
    slug: str | None = None
    name: str
    description: str
    servings: int | None = None
    serving_size: str
    prep_mins: int | None = None
    cook_mins: int | None = None
    tags: list[str]
    category: str
    cuisine: str
    contributor: str
    source: str
    source_url: str
    source_title: str
    source_year: str
    collection: str
    license: str
    nutrition: NutritionOut | None = None
    nutrition_ranges: NutritionRangesOut | None = None
    # How complete the panel is (full, lower_bound, unknown), and which
    # active nutrition filters this recipe only might meet.
    nutrition_tier: str
    nutrition_flags: list[str]

    @staticmethod
    def resolve_nutrition_ranges(obj):
        return nutrition_ranges_for(obj)

    @staticmethod
    def resolve_nutrition_tier(obj):
        return nutrition_tier(obj)

    @staticmethod
    def resolve_nutrition_flags(obj):
        return nutrition_flags(obj)


class RecipeDetailOut(RecipeListOut):
    directions: str
    attribution: str
    ingredients: list[RecipeIngredientOut]


class FinderRecipeOut(Schema):
    recipe: RecipeListOut
    matched: list[str]
    missing: list[str]
    matched_ingredients: int
    total_ingredients: int
    pantry_coverage: float


class FinderOut(Schema):
    count: int
    ingredients: list[str]
    unmatched: list[str]
    items: list[FinderRecipeOut]


class CategoryCountOut(Schema):
    category: str
    count: int


class CuisineCountOut(Schema):
    cuisine: str
    count: int


class StatsOut(Schema):
    recipes: int
    ingredients: int
    ingredients_total: int
    collections: int
    categories: list[CategoryCountOut]
    cuisines: list[CuisineCountOut]
    nutrition_live: bool = False
