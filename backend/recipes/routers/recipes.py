from typing import Literal

from ninja import Router
from ninja.errors import HttpError
from ninja.pagination import PageNumberPagination, paginate

from ..finder import find_recipes, pantry_terms
from ..models import Recipe
from django.conf import settings

from ..nutrition_filters import (
    apply_nutrition_filters,
    apply_range_filters,
    hidden_for_lack_of_data,
)
from ..schemas import FinderOut, RecipeDetailOut, RecipeListOut

router = Router(tags=["recipes"])


def get_recipe_or_404(**lookup):
    recipe = (
        Recipe.objects.select_related("nutrition", "nutrition_range")
        .prefetch_related("ingredients__ingredient")
        .filter(**lookup)
        .first()
    )
    if recipe is None:
        raise HttpError(404, "Recipe not found")
    return recipe


@router.get("/", response=list[RecipeListOut])
@paginate(PageNumberPagination, page_size=20)
def list_recipes(
    request,
    q: str | None = None,
    category: str | None = None,
    cuisine: str | None = None,
    contributor: str | None = None,
    tag: str | None = None,
    kcal_min: float | None = None,
    kcal_max: float | None = None,
    protein_min: float | None = None,
    protein_max: float | None = None,
):
    recipes = _filtered(
        Recipe.objects.select_related("nutrition", "nutrition_range"),
        q=q, category=category, cuisine=cuisine, contributor=contributor, tag=tag,
    )
    apply = apply_range_filters if settings.NUTRITION_RANGES_LIVE else apply_nutrition_filters
    return apply(
        recipes,
        kcal_min=kcal_min,
        kcal_max=kcal_max,
        protein_min=protein_min,
        protein_max=protein_max,
    )


@router.get("/nutrition-hidden", response=dict[str, int])
def nutrition_hidden(
    request,
    q: str | None = None,
    category: str | None = None,
    cuisine: str | None = None,
    contributor: str | None = None,
    tag: str | None = None,
    kcal_min: float | None = None,
    kcal_max: float | None = None,
    protein_min: float | None = None,
    protein_max: float | None = None,
):
    """Recipes a nutrition filter leaves out only for having no figure."""
    if not settings.NUTRITION_RANGES_LIVE:
        return {"count": 0}
    recipes = _filtered(
        Recipe.objects.all(), q=q, category=category, cuisine=cuisine, contributor=contributor, tag=tag
    )
    return {
        "count": hidden_for_lack_of_data(
            recipes, kcal_min=kcal_min, kcal_max=kcal_max, protein_min=protein_min, protein_max=protein_max
        )
    }


def _filtered(recipes, *, q, category, cuisine, contributor, tag):
    if q:
        recipes = recipes.filter(name__icontains=q)
    if category:
        recipes = recipes.filter(category=category)
    if cuisine:
        recipes = recipes.filter(cuisine=cuisine)
    if contributor:
        recipes = recipes.filter(contributor__icontains=contributor)
    if tag:
        # JSONField containment is not supported on SQLite, so fall back to a
        # text match against the serialized list. Good enough for filtering.
        recipes = recipes.filter(tags__icontains=tag)
    return recipes


@router.get("/finder", response=FinderOut)
def find_by_ingredients(
    request,
    ingredients: str,
    page: int = 1,
    page_size: int = 20,
    mode: Literal["any", "most"] = "any",
):
    recipes = Recipe.objects.select_related("nutrition", "nutrition_range").prefetch_related(
        "ingredients__ingredient"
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
