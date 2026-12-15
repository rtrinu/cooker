import difflib
import re

from ninja import Router
from ninja.errors import HttpError
from ninja.pagination import PageNumberPagination, paginate

from django.db.models import Count
from django.db.models.functions import Length
from django.http import HttpResponse

from ..caching import browser_cacheable, cached
from ..models import Ingredient
from ..schemas import IngredientDetailOut, IngredientOut

router = Router(tags=["ingredients"])


@router.get("/", response=list[IngredientOut])
@paginate(PageNumberPagination, page_size=20)
def list_ingredients(
    request,
    q: str | None = None,
    category: str | None = None,
    include_unused: bool = False,
):
    # The pantry is the index behind the recipes, not the whole USDA catalogue.
    # Unused foods are still reachable by id and through the admin.
    ingredients = Ingredient.objects.all()
    if not include_unused:
        ingredients = ingredients.filter(recipeingredient__isnull=False)
    if q:
        ingredients = ingredients.filter(name__icontains=q)
    if category:
        ingredients = ingredients.filter(category=category)
    return ingredients.order_by("name").distinct()


WORD = re.compile(r"[a-z]+")


def used_vocabulary():
    """Every word (3+ letters) in the names of ingredients some recipe uses."""
    names = (
        Ingredient.objects.filter(recipeingredient__isnull=False)
        .values_list("name", flat=True)
        .distinct()
    )
    return {
        word
        for name in names
        for word in WORD.findall(name.casefold())
        if len(word) >= 3
    }


def correct_words(text, vocabulary):
    """Replace misspelt words with their closest vocabulary word.

    Returns None when nothing changed, so a miss on correctly spelt words is
    not searched twice. Words under four letters are too ambiguous to correct.
    """
    words = WORD.findall(text.casefold())
    corrected = []
    for word in words:
        match = None
        if len(word) >= 4 and word not in vocabulary:
            match = next(
                iter(difflib.get_close_matches(word, vocabulary, n=1, cutoff=0.8)),
                None,
            )
        corrected.append(match or word)
    return corrected if corrected != words else None


def _suggestion_rows(ingredients, limit):
    rows = list(
        ingredients.annotate(name_length=Length("name"))
        .order_by("name_length", "name")
        .distinct()[: limit * 4]
    )
    # Recipe cards often carry compound lines ("sugar and butter each"); they
    # are useful in a recipe but not in a pantry autocomplete.
    return [
        ingredient
        for ingredient in rows
        if not any(
            marker in ingredient.name.casefold()
            for marker in (" and ", " or ", " each", " with ")
        )
    ][:limit]


@router.get("/suggestions", response=list[IngredientOut])
def suggest_ingredients(request, q: str = "", limit: int = 12):
    """Autocomplete limited to ingredients some recipe actually uses.

    The USDA import adds thousands of foods nobody can cook with on their own
    (babyfood, restaurant items); sending those to the pantry input would make
    the suggestion list useless.
    """
    text = " ".join(q.split())
    if not text:
        return []
    limit = max(1, min(20, limit))
    used = Ingredient.objects.filter(recipeingredient__isnull=False)
    exact = _suggestion_rows(used.filter(name__icontains=text), limit)
    # Typo correction only runs on a miss, so correct spellings keep exactly
    # the results they had before.
    if exact:
        return exact
    words = correct_words(text, used_vocabulary())
    if words is None:
        return []
    for word in words:
        used = used.filter(name__icontains=word)
    return _suggestion_rows(used, limit)


POPULAR_LIMIT = 5000


@router.get("/popular", response=list[IngredientOut])
def popular_ingredients(request, response: HttpResponse, limit: int = 2000):
    """The ingredients most recipes use, most used first, in one response.

    For lists that must be whole on the client, such as the pantry picker and
    the homepage's spelling vocabulary. Paging through every used ingredient
    took hundreds of requests once the catalogue held tens of thousands of
    imported names, most of them used by a single recipe.
    """
    limit = max(1, min(POPULAR_LIMIT, limit))
    browser_cacheable(response)
    # Cached once at the largest size; smaller lists are its head.
    ranked = cached(
        "popular",
        lambda: list(
            Ingredient.objects.annotate(uses=Count("recipeingredient"))
            .filter(uses__gt=0)
            .order_by("-uses", "name")[:POPULAR_LIMIT]
        ),
    )
    return ranked[:limit]


@router.get("/{ingredient_id}", response=IngredientDetailOut)
def get_ingredient(request, ingredient_id: int):
    ingredient = (
        Ingredient.objects.prefetch_related("measures", "nutrition")
        .filter(id=ingredient_id)
        .first()
    )
    if ingredient is None:
        raise HttpError(404, "Ingredient not found")
    return ingredient
