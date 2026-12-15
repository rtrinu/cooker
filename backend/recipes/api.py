from ninja import NinjaAPI

from django.db.models import Count

from django.http import HttpResponse

from .caching import browser_cacheable, cached
from .models import Ingredient, Recipe
from .routers import ingredients, recipes
from .schemas import StatsOut

api = NinjaAPI(
    title="Cooker API",
    version="1.0.0",
    description="Read-only API for the recipe archive.",
    # The schema is for the frontend's generated types (dump_openapi), not a
    # public reference, so neither the docs page nor the schema is served.
    docs_url=None,
    openapi_url=None,
)

api.add_router("/recipes", recipes.router)
api.add_router("/ingredients", ingredients.router)


@api.get("/health", tags=["meta"])
def health(request):
    return {"ok": True}


@api.get("/stats", response=StatsOut, tags=["meta"])
def stats(request, response: HttpResponse):
    browser_cacheable(response)
    return cached("stats", _stats)


def _stats():
    return {
        "recipes": Recipe.objects.count(),
        "ingredients": Ingredient.objects.filter(recipeingredient__isnull=False)
        .distinct()
        .count(),
        "ingredients_total": Ingredient.objects.count(),
        "collections": Recipe.objects.exclude(collection="")
        .values("collection")
        .distinct()
        .count(),
        "categories": list(
            Recipe.objects.exclude(category="")
            .values("category")
            .annotate(count=Count("id"))
            .order_by("-count", "category")
        ),
        "cuisines": list(
            Recipe.objects.exclude(cuisine="")
            .values("cuisine")
            .annotate(count=Count("id"))
            .order_by("-count", "cuisine")
        ),
    }
