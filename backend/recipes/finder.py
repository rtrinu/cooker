"""Rank recipes by how much of a pantry the user already has.

The matcher here is deliberately broader than the import matcher. Import has
to be certain because a wrong match poisons nutrition; the finder only has to
decide whether a recipe uses something the user typed. A pantry term counts
when its significant tokens are a subset of an ingredient's tokens or the
other way round, so ``sugar`` finds ``white sugar`` and ``chicken breast``
finds ``chicken``.
"""

import threading
from collections import defaultdict
from dataclasses import dataclass, field

from django.db.models import Count, Max, Sum, TextField
from django.db.models.functions import Cast, Length

from .household import household_line, is_household
from .matching import significant, tokenize
from .wording import food_name


@dataclass(frozen=True)
class PantryTerm:
    display: str
    tokens: frozenset[str]


@dataclass
class FinderHit:
    recipe: object
    matched: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    matched_ingredients: int = 0
    total_ingredients: int = 0

    @property
    def to_buy(self):
        """Distinct ingredients the recipe needs that the pantry does not cover."""
        return self.total_ingredients - self.matched_ingredients

    @property
    def pantry_coverage(self):
        if not self.total_ingredients:
            return 0.0
        return self.matched_ingredients / self.total_ingredients


@dataclass
class FinderResult:
    """One page of a finder search and the number of recipes it ranks."""

    count: int
    items: list[FinderHit]
    unmatched: list[str]


def pantry_terms(raw):
    """Split a comma-separated pantry into de-duplicated token sets."""
    terms = []
    seen = set()
    for chunk in str(raw or "").split(","):
        display = " ".join(chunk.split())
        tokens = frozenset(significant(tokenize(display)))
        if not tokens:
            continue
        key = tuple(sorted(tokens))
        if key in seen:
            continue
        seen.add(key)
        terms.append(PantryTerm(display, tokens))
    return terms


# Words that turn a food into a different one: "peanut butter" is not butter
# and "coconut milk" is not milk, so a pantry with one doesn't cover the other
# (tokens are singular, as tokenize() leaves them). Keep in step with
# COMPOUNDS in frontend/src/lib/pantry.ts.
COMPOUNDS = {
    "butter": frozenset({
        "peanut", "nut", "apple", "cocoa", "shea", "sunflower", "almond",
        "cashew", "pumpkin", "bean", "lettuce", "coconut", "soy", "cookie",
        "pecan", "hazelnut", "pistachio", "walnut",
    }),
    "milk": frozenset({
        "coconut", "almond", "soy", "oat", "rice", "cashew", "hemp",
    }),
    "cream": frozenset({"ice", "tartar", "coconut", "cheese"}),
    "cheese": frozenset({"cream"}),
}


def compound_apart(smaller, larger):
    """True when ``larger`` makes a word of ``smaller`` into another food."""
    extra = larger - smaller
    return any(COMPOUNDS.get(token, frozenset()) & extra for token in smaller)


def terms_touch(left, right):
    """True when either token set describes the other, ignoring empty sets."""
    if not left or not right:
        return False
    if left <= right:
        return not compound_apart(left, right)
    if right <= left:
        return not compound_apart(right, left)
    return False


# The catalogue the finder ranks against: every ingredient's tokens and every
# recipe's ingredient lines. Tokenising tens of thousands of names and reading
# every line on each search took seconds once the imported corpora arrived, so
# it is built once and reused. A cheap fingerprint of both tables is checked on
# every search, which also notices writes from other processes (an import run
# from the command line); writes in this process clear it at once.
_catalogue = None
_catalogue_lock = threading.Lock()


@dataclass
class _Catalogue:
    fingerprint: tuple
    # ingredient id -> (name, significant tokens of the name and its aliases)
    ingredients: dict
    # token -> ids of the ingredients that have it
    by_token: dict
    # recipe id -> ingredient ids in line order
    lines: dict
    # ingredient id -> ids of the recipes that use it
    used_by: dict
    # (recipe id, ingredient id) pairs whose lines are plain water or ice,
    # which every kitchen has whatever the pantry says
    household: frozenset = frozenset()


def _fingerprint():
    from .models import Ingredient, RecipeIngredient

    ingredients = Ingredient.objects.aggregate(
        count=Count("pk"),
        top=Max("pk"),
        names=Sum(Length("name")),
        aliases=Sum(Length(Cast("aliases", TextField()))),
    )
    # Repointing a line at another ingredient changes the id sum, not the count.
    lines = RecipeIngredient.objects.aggregate(
        count=Count("pk"), top=Max("pk"), ingredients=Sum("ingredient_id")
    )
    return tuple(ingredients.values()) + tuple(lines.values())


def _build(fingerprint):
    from .models import Ingredient, RecipeIngredient

    ingredients = {}
    by_token = defaultdict(set)
    rows = Ingredient.objects.values_list("pk", "name", "aliases").iterator(
        chunk_size=5000
    )
    for pk, name, aliases in rows:
        tokens = set(significant(tokenize(name)))
        for alias in aliases or []:
            tokens.update(significant(tokenize(alias)))
        tokens = frozenset(tokens)
        ingredients[pk] = (name, tokens)
        for token in tokens:
            by_token[token].add(pk)

    lines = {}
    used_by = defaultdict(set)
    rows = (
        RecipeIngredient.objects.order_by("recipe_id", "position", "pk")
        .values_list("recipe_id", "ingredient_id")
        .iterator(chunk_size=20000)
    )
    for recipe_id, ingredient_id in rows:
        lines.setdefault(recipe_id, []).append(ingredient_id)
        used_by[ingredient_id].add(recipe_id)

    # A pair counts only when every one of its lines is plain water or ice,
    # so "rose water" matched to bottled water stays something to buy.
    household_ids = [pk for pk, (name, _) in ingredients.items() if is_household(name)]
    verdicts = defaultdict(list)
    rows = RecipeIngredient.objects.filter(ingredient_id__in=household_ids).values_list(
        "recipe_id", "ingredient_id", "raw_text"
    )
    for recipe_id, ingredient_id, raw_text in rows:
        name = ingredients[ingredient_id][0]
        verdicts[recipe_id, ingredient_id].append(household_line(raw_text, name))
    household = frozenset(pair for pair, seen in verdicts.items() if all(seen))
    return _Catalogue(
        fingerprint, ingredients, dict(by_token), lines, dict(used_by), household
    )


def _current_catalogue():
    global _catalogue
    fingerprint = _fingerprint()
    with _catalogue_lock:
        if _catalogue is None or _catalogue.fingerprint != fingerprint:
            _catalogue = _build(fingerprint)
        return _catalogue


def warm_catalogue():
    """Build the catalogue in a background thread, so the first search after
    the server starts doesn't wait the second or so it takes. Each server
    process holds its own copy, so each warms its own."""

    def build():
        from django.db import connection

        try:
            _current_catalogue()
        except Exception:  # the first search will build it instead
            pass
        finally:
            connection.close()

    threading.Thread(target=build, name="finder-catalogue", daemon=True).start()


def forget_catalogue(**kwargs):
    """Drop the cached catalogue; connected to ingredient and line writes."""
    global _catalogue
    with _catalogue_lock:
        _catalogue = None


def _touching_ingredients(term, catalogue):
    """Ids of the ingredients ``term`` touches, by the rule of :func:`terms_touch`."""
    by_token = catalogue.by_token
    sets = [by_token.get(token, set()) for token in term.tokens]
    # The ingredient's tokens include every term token...
    touched = set.intersection(*sets) if all(sets) else set()
    touched = {
        pk for pk in touched
        if not compound_apart(term.tokens, catalogue.ingredients[pk][1])
    }
    # ...or the term's tokens include every ingredient token.
    for pk in set().union(*sets) - touched:
        tokens = catalogue.ingredients[pk][1]
        if tokens <= term.tokens and not compound_apart(tokens, term.tokens):
            touched.add(pk)
    return touched


def _line_wording(recipe_ids):
    """recipe id -> [(ingredient id, source wording)] in line order."""
    from .models import RecipeIngredient

    lines = defaultdict(list)
    rows = (
        RecipeIngredient.objects.filter(recipe_id__in=recipe_ids)
        .order_by("recipe_id", "position", "pk")
        .values_list("recipe_id", "ingredient_id", "raw_text")
    )
    for recipe_id, ingredient_id, raw_text in rows:
        lines[recipe_id].append((ingredient_id, raw_text))
    return lines


def _shopping_name(raw_text, name, tokens):
    """What a to-buy line calls its food: the recipe's word for it ("chili
    powder", not "Spices, chili powder") when that word still finds the same
    ingredient, so putting it in the pantry ticks the line off."""
    wording = food_name(raw_text)
    if wording and terms_touch(frozenset(significant(tokenize(wording))), tokens):
        return wording
    return name


def find_recipes(recipes, raw_ingredients, page=1, page_size=20, mode="any"):
    """Return a :class:`FinderResult` for a pantry.

    ``recipes`` is a ``Recipe`` queryset; only recipes in it are ranked.
    Ranking runs on the cached ingredient tokens and recipe lines, and full
    ``Recipe`` objects, with whatever ``recipes`` selects and prefetches, are
    fetched for the returned page only. Both modes list every recipe that uses
    at least one pantry term. ``mode="any"`` ranks by fewest ingredients still
    to buy, so a nearly complete short recipe beats a long one the pantry
    barely starts. ``mode="most"`` ranks by how many pantry terms the recipe
    uses first, so the recipe that uses up most of the pantry leads. Ties fall
    to fewer to buy, then the larger share covered, then name. Recipes whose
    ingredient list is incomplete follow all the others in both modes: their
    short lists would otherwise pass for nearly finished shopping.
    """
    terms = pantry_terms(raw_ingredients)
    if not terms:
        return FinderResult(0, [], [])

    catalogue = _current_catalogue()
    # ingredient id -> indexes of the pantry terms it touches, in term order
    touching = defaultdict(list)
    for position, term in enumerate(terms):
        for pk in _touching_ingredients(term, catalogue):
            touching[pk].append(position)
    if not touching:
        return FinderResult(0, [], [term.display for term in terms])

    candidates = set()
    for pk in touching:
        candidates |= catalogue.used_by.get(pk, set())
    facts = {
        pk: (incomplete, name.casefold())
        for pk, name, incomplete in recipes.values_list(
            "pk", "name", "ingredients_incomplete"
        )
        if pk in candidates
    }

    matched_terms_seen = set()
    hits = []
    # Recipe id order, so ties that survive every sort key keep a fixed order.
    for recipe_id in sorted(facts):
        ingredient_ids = catalogue.lines[recipe_id]
        # Every term a line touches counts as used: "chicken breast" uses
        # both a "chicken" and a "chicken breast" pantry term, and the
        # most-ingredients ranking must see both.
        used = set()
        matched = []
        for ingredient_id in ingredient_ids:
            for position in touching.get(ingredient_id, ()):
                if position not in used:
                    used.add(position)
                    matched.append(position)
        matched_terms_seen.update(used)
        distinct = set(ingredient_ids)
        have = distinct & touching.keys()
        have |= {pk for pk in distinct if (recipe_id, pk) in catalogue.household}
        hits.append(
            FinderHit(
                recipe=recipe_id,
                matched=[terms[position].display for position in matched],
                matched_ingredients=len(have),
                total_ingredients=len(distinct),
            )
        )

    hits.sort(
        key=lambda hit: (
            facts[hit.recipe][0],
            -len(hit.matched) if mode == "most" else 0,
            hit.to_buy,
            -hit.pantry_coverage,
            facts[hit.recipe][1],
        )
    )

    unmatched = [
        term.display
        for position, term in enumerate(terms)
        if position not in matched_terms_seen
    ]

    page = max(1, int(page or 1))
    page_size = min(50, max(1, int(page_size or 20)))
    start = (page - 1) * page_size
    items = hits[start : start + page_size]
    loaded = recipes.in_bulk([hit.recipe for hit in items])
    ingredients = catalogue.ingredients
    wording = _line_wording([hit.recipe for hit in items])
    for hit in items:
        # What is still to buy is only shown for this page, so only this page
        # pays for it.
        missing_seen = set()
        for ingredient_id, raw_text in wording.get(hit.recipe, []):
            if ingredient_id in touching or (hit.recipe, ingredient_id) in catalogue.household:
                continue
            name = _shopping_name(raw_text, *ingredients[ingredient_id])
            key = name.casefold()
            if key not in missing_seen:
                missing_seen.add(key)
                hit.missing.append(name)
        hit.recipe = loaded[hit.recipe]
    return FinderResult(count=len(hits), items=items, unmatched=unmatched)
