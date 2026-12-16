from typing import Literal

from ninja import Router
from ninja.errors import HttpError
from ninja.pagination import PageNumberPagination, paginate

from ..allergens import ALLERGEN_ORDER
from ..finder import find_recipes, pantry_terms
from ..models import DIET_FIELDS, Recipe
from ..nutrition_filters import apply_nutrition_filters
from ..schemas import FinderOut, RecipeDetailOut, RecipeListOut

router = Router(tags=["recipes"])


def get_recipe_or_404(**lookup):
    recipe = (
        Recipe.objects.select_related("nutrition")
        .prefetch_related("ingredients__ingredient")
        .filter(**lookup)
        .first()
    )
    if recipe is None:
        raise HttpError(404, "Recipe not found")
    return recipe


def filter_cuisine_and_diet(recipes, cuisine=None, diet=None, free_from=None, max_mins=None):
    if max_mins:
        recipes = recipes.filter(total_mins__lte=max_mins)
    if free_from:
        # Comma-separated allergen codes, none of which may be present. A list
        # with gaps can't vouch for what it leaves out, so those recipes go.
        for code in (part.strip() for part in free_from.split(",")):
            if not code:
                continue
            if code not in ALLERGEN_ORDER:
                raise HttpError(
                    400, f"Unknown allergen '{code}'; use {', '.join(ALLERGEN_ORDER)}"
                )
            recipes = recipes.exclude(allergen_codes__contains=f",{code},")
        recipes = recipes.filter(ingredients_incomplete=False)
    if cuisine:
        recipes = recipes.filter(cuisine=cuisine)
    if diet:
        # Comma-separated, every tag must hold: "vegan,gluten-free".
        for name in (part.strip() for part in diet.split(",")):
            if not name:
                continue
            field = DIET_FIELDS.get(name)
            if field is None:
                raise HttpError(
                    400, f"Unknown diet '{name}'; use {', '.join(DIET_FIELDS)}"
                )
            recipes = recipes.filter(**{field: True})
    return recipes


@router.get("/", response=list[RecipeListOut])
@paginate(PageNumberPagination, page_size=20)
def list_recipes(
    request,
    q: str | None = None,
    category: str | None = None,
    cuisine: str | None = None,
    contributor: str | None = None,
    tag: str | None = None,
    diet: str | None = None,
    free_from: str | None = None,
    max_mins: int | None = None,
    kcal_min: float | None = None,
    kcal_max: float | None = None,
    protein_min: float | None = None,
    protein_max: float | None = None,
    basis: Literal["serving", "whole", "per100g"] = "serving",
):
    recipes = Recipe.objects.select_related("nutrition")
    if q:
        recipes = recipes.filter(name__icontains=q)
    if category:
        recipes = recipes.filter(category=category)
    if contributor:
        recipes = recipes.filter(contributor__icontains=contributor)
    if tag:
        # JSONField containment is not supported on SQLite, so fall back to a
        # text match against the serialized list. Good enough for filtering.
        recipes = recipes.filter(tags__icontains=tag)
    recipes = filter_cuisine_and_diet(recipes, cuisine, diet, free_from, max_mins)
    return apply_nutrition_filters(
        recipes,
        kcal_min=kcal_min,
        kcal_max=kcal_max,
        protein_min=protein_min,
        protein_max=protein_max,
        basis=basis,
    )


@router.get("/finder", response=FinderOut)
def find_by_ingredients(
    request,
    ingredients: str,
    page: int = 1,
    page_size: int = 20,
    mode: Literal["any", "most"] = "any",
    slugs: str | None = None,
    diet: str | None = None,
    free_from: str | None = None,
    max_mins: int | None = None,
    cuisine: str | None = None,
    kcal_min: float | None = None,
    kcal_max: float | None = None,
    protein_min: float | None = None,
    protein_max: float | None = None,
    basis: Literal["whole", "per100g"] = "whole",
):
    """Rank recipes by a pantry, within the filters given.

    Calorie and protein limits are for the whole recipe or per 100 g: few
    recipes state a serving count, so a per-serving limit could judge almost
    none of them. A whole-recipe lower bound is kept while it may still pass;
    one with no panel at all is left out, because the ranking would otherwise
    put it among recipes known to pass.
    """
    recipes = Recipe.objects.select_related("nutrition").prefetch_related(
        "ingredients__ingredient"
    )
    recipes = filter_cuisine_and_diet(recipes, cuisine, diet, free_from, max_mins)
    if any(v is not None for v in (kcal_min, kcal_max, protein_min, protein_max)):
        recipes = recipes.exclude(nutrition__isnull=True)
        if basis == "per100g":
            recipes = recipes.exclude(nutrition__weight_g__lte=0)
    recipes = apply_nutrition_filters(
        recipes,
        kcal_min=kcal_min,
        kcal_max=kcal_max,
        protein_min=protein_min,
        protein_max=protein_max,
        basis=basis,
    )
    if slugs:
        # Rank only these recipes. A recipe's sort key does not depend on the
        # others, so they come back in the order they hold in the full results.
        recipes = recipes.filter(
            slug__in=[slug.strip() for slug in slugs.split(",") if slug.strip()]
        )
    result = find_recipes(
        recipes, ingredients, page=page, page_size=page_size, mode=mode
    )
    return {
        "count": result.count,
        "ingredients": [term.display for term in pantry_terms(ingredients)],
        "unmatched": result.unmatched,
        "items": [
            {
                "recipe": hit.recipe,
                "matched": hit.matched,
                "missing": hit.missing,
                "matched_ingredients": hit.matched_ingredients,
                "total_ingredients": hit.total_ingredients,
                "pantry_coverage": hit.pantry_coverage,
            }
            for hit in result.items
        ],
    }


@router.get("/slug/{slug}", response=RecipeDetailOut)
def get_recipe_by_slug(request, slug: str):
    return get_recipe_or_404(slug=slug)


@router.get("/{recipe_id}", response=RecipeDetailOut)
def get_recipe(request, recipe_id: int):
    return get_recipe_or_404(id=recipe_id)
