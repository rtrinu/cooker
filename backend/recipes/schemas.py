from datetime import date, datetime

from ninja import Schema

from .household import household_line
from .nutrition_filters import nutrition_flags, nutrition_tier
from .wording import display_name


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
    # The food in the recipe's own words; ``ingredient.name`` is what it was
    # matched to for nutrition.
    display_name: str
    position: int
    # The line's resolved mass and how it was obtained. ``grams`` is null when
    # the amount could not be converted; the method and detail explain why.
    grams: float | None = None
    grams_method: str = ""
    grams_detail: str = ""
    grams_confidence: float | None = None
    # Plain water or ice: every kitchen has it, so it is never to buy.
    household: bool = False

    @staticmethod
    def resolve_display_name(obj):
        return display_name(obj.raw_text, obj.ingredient.name)

    @staticmethod
    def resolve_household(obj):
        return household_line(obj.raw_text, obj.ingredient.name)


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


class PhotoOut(Schema):
    url: str
    kind: str
    subject: str
    credit: str
    license: str
    page_url: str


class RecipeListOut(Schema):
    id: int
    slug: str | None = None
    name: str
    description: str
    servings: int | None = None
    serving_size: str
    prep_mins: int | None = None
    cook_mins: int | None = None
    # Start to table, estimated from the method, and the waiting part of it.
    total_mins: int | None = None
    wait_mins: int | None = None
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
    # A picture: "recipe" is this recipe's own photo, "example" a freely
    # licensed photo of the kind of dish (``photo_subject``), with its credit.
    photo: PhotoOut | None = None
    # Dietary tags estimated from the ingredient lines, and pork, alcohol or
    # shellfish when a line names them. Estimates, not certifications.
    diet: list[str]
    diet_contains: list[str]
    # Codes of the 14 major allergens the ingredient lines name (see
    # ``recipes.allergens``). An estimate: check product labels.
    allergens: list[str]
    # Foods the directions use but the ingredient list leaves out, and whether
    # there are enough of them to call the list incomplete.
    missing_ingredients: list[str]
    ingredients_incomplete: bool
    nutrition: NutritionOut | None = None
    # How complete the panel is (full, lower_bound, unknown), and which
    # active nutrition filters this recipe only might meet.
    nutrition_tier: str
    nutrition_flags: list[str]

    @staticmethod
    def resolve_photo(obj):
        if not getattr(obj, "photo_url", ""):
            return None
        return {
            "url": obj.photo_url,
            "kind": obj.photo_kind,
            "subject": obj.photo_subject,
            "credit": obj.photo_credit,
            "license": obj.photo_license,
            "page_url": obj.photo_page_url,
        }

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
