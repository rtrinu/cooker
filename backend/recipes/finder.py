"""Rank recipes by how much of a pantry the user already has.

The matcher here is deliberately broader than the import matcher. Import has
to be certain because a wrong match poisons nutrition; the finder only has to
decide whether a recipe uses something the user typed. A pantry term counts
when its significant tokens are a subset of an ingredient's tokens or the
other way round, so ``sugar`` finds ``white sugar`` and ``chicken breast``
finds ``chicken``.
"""

from dataclasses import dataclass, field

from .matching import significant, tokenize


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


def terms_touch(left, right):
    """True when either token set describes the other, ignoring empty sets."""
    if not left or not right:
        return False
    return left <= right or right <= left


def _ingredient_tokens(ingredient_ids):
    """``{id: (name, tokens)}`` for the given ingredient ids, in one query."""
    from .models import Ingredient

    info = {}
    rows = Ingredient.objects.filter(pk__in=ingredient_ids).values_list(
        "pk", "name", "aliases"
    )
    for pk, name, aliases in rows:
        tokens = set(significant(tokenize(name)))
        for alias in aliases or []:
            tokens.update(significant(tokenize(alias)))
        info[pk] = (name, frozenset(tokens))
    return info


def _matching_ingredient_ids(terms):
    """Ids of every ingredient a pantry term touches, scanning names once."""
    from .models import Ingredient

    matched = set()
    rows = Ingredient.objects.values_list("pk", "name", "aliases").iterator(
        chunk_size=5000
    )
    for pk, name, aliases in rows:
        tokens = set(significant(tokenize(name)))
        for alias in aliases or []:
            tokens.update(significant(tokenize(alias)))
        if any(terms_touch(term.tokens, tokens) for term in terms):
            matched.add(pk)
    return matched


def find_recipes(recipes, raw_ingredients, page=1, page_size=20, mode="any"):
    """Return a :class:`FinderResult` for a pantry.

    ``recipes`` is a ``Recipe`` queryset. Only recipes that use at least one
    pantry term can be listed, so the candidates are narrowed in the database
    and ranked from ``(recipe, ingredient)`` id pairs; full ``Recipe`` objects,
    with ``nutrition`` and ``ingredients__ingredient`` loaded, are fetched for
    the returned page only. Both modes list every recipe that uses at least
    one pantry term. ``mode="any"`` ranks by fewest ingredients still to buy,
    so a nearly complete short recipe beats a long one the pantry barely
    starts. ``mode="most"`` ranks by how many pantry terms the recipe uses
    first, so the recipe that uses up most of the pantry leads. Ties fall to
    fewer to buy, then the larger share covered, then name. Recipes whose
    ingredient list is incomplete follow all the others in both modes: their
    short lists would otherwise pass for nearly finished shopping.
    """
    from .models import RecipeIngredient

    terms = pantry_terms(raw_ingredients)
    if not terms:
        return FinderResult(0, [], [])

    matched_ids = _matching_ingredient_ids(terms)
    if not matched_ids:
        return FinderResult(0, [], [term.display for term in terms])

    candidates = recipes.filter(ingredients__ingredient_id__in=matched_ids).values(
        "pk"
    )
    lines = (
        RecipeIngredient.objects.filter(recipe_id__in=candidates)
        .order_by("recipe_id", "position", "pk")
        .values_list("recipe_id", "ingredient_id")
    )
    recipe_lines = {}
    for recipe_id, ingredient_id in lines:
        recipe_lines.setdefault(recipe_id, []).append(ingredient_id)
    info = _ingredient_tokens({i for ids in recipe_lines.values() for i in ids})
    facts = {
        pk: (incomplete, name.casefold())
        for pk, name, incomplete in recipes.model.objects.filter(
            pk__in=recipe_lines
        ).values_list("pk", "name", "ingredients_incomplete")
    }

    matched_terms_seen = set()
    hits = []
    for recipe_id, ingredient_ids in recipe_lines.items():
        matched = []
        matched_ingredient_ids = set()
        missing = []
        missing_seen = set()
        for ingredient_id in ingredient_ids:
            name, tokens = info[ingredient_id]
            # Every term a line touches counts as used: "chicken breast" uses
            # both a "chicken" and a "chicken breast" pantry term, and the
            # most-ingredients ranking must see both.
            line_matched = False
            for term in terms:
                if terms_touch(term.tokens, tokens):
                    line_matched = True
                    if term.display not in matched:
                        matched.append(term.display)
                    matched_terms_seen.add(term.display)
            if line_matched:
                matched_ingredient_ids.add(ingredient_id)
            else:
                key = name.casefold()
                if key not in missing_seen:
                    missing_seen.add(key)
                    missing.append(name)

        if matched_ingredient_ids:
            hits.append(
                FinderHit(
                    recipe=recipe_id,
                    matched=matched,
                    missing=missing,
                    matched_ingredients=len(matched_ingredient_ids),
                    total_ingredients=len(set(ingredient_ids)),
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
        term.display for term in terms if term.display not in matched_terms_seen
    ]

    page = max(1, int(page or 1))
    page_size = min(50, max(1, int(page_size or 20)))
    start = (page - 1) * page_size
    items = hits[start : start + page_size]
    loaded = recipes.in_bulk([hit.recipe for hit in items])
    for hit in items:
        hit.recipe = loaded[hit.recipe]
    return FinderResult(count=len(hits), items=items, unmatched=unmatched)
