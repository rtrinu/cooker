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
    """One page of a finder search plus the size of each tab.

    ``any_count`` counts recipes that use at least one pantry term,
    ``all_count`` those that use every term; ``items`` is the requested page
    of the requested tab.
    """

    any_count: int
    all_count: int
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


def ingredient_tokens(ingredient):
    """Significant tokens for an ingredient name and every alias it carries."""
    tokens = set(significant(tokenize(ingredient.name)))
    for alias in ingredient.aliases or []:
        tokens.update(significant(tokenize(alias)))
    return frozenset(tokens)


def terms_touch(left, right):
    """True when either token set describes the other, ignoring empty sets."""
    if not left or not right:
        return False
    return left <= right or right <= left


def find_recipes(recipes, raw_ingredients, page=1, page_size=20, mode="any"):
    """Return a :class:`FinderResult` for a pantry.

    ``recipes`` is an iterable of ``Recipe`` objects with ``nutrition`` and
    ``ingredients__ingredient`` selected. ``mode="any"`` lists every recipe
    that uses at least one pantry term; ``mode="all"`` only those that use
    every term. Both are ranked the same way: fewest ingredients still to buy,
    then the larger share of the recipe the pantry covers, then name, so a
    nearly complete short recipe beats a long one the pantry barely starts.
    """
    terms = pantry_terms(raw_ingredients)
    if not terms:
        return FinderResult(0, 0, [], [])

    all_ingredient_tokens = {}
    matched_terms_seen = set()
    hits = []

    for recipe in recipes:
        lines = list(recipe.ingredients.all())
        matched = []
        recipe_token_sets = []
        ingredient_ids = set()
        for line in lines:
            ingredient_ids.add(line.ingredient_id)
            tokens = all_ingredient_tokens.get(line.ingredient_id)
            if tokens is None:
                tokens = ingredient_tokens(line.ingredient)
                all_ingredient_tokens[line.ingredient_id] = tokens
            recipe_token_sets.append((line, tokens))

        matched_ingredient_ids = set()
        missing = []
        missing_seen = set()
        for line, tokens in recipe_token_sets:
            # Every term a line touches counts as used: "chicken breast" uses
            # both a "chicken" and a "chicken breast" pantry term, and the
            # all-ingredients tab must see both.
            line_matched = False
            for term in terms:
                if terms_touch(term.tokens, tokens):
                    line_matched = True
                    if term.display not in matched:
                        matched.append(term.display)
                    matched_terms_seen.add(term.display)
            if line_matched:
                matched_ingredient_ids.add(line.ingredient_id)
            else:
                key = line.ingredient.name.casefold()
                if key not in missing_seen:
                    missing_seen.add(key)
                    missing.append(line.ingredient.name)

        if matched_ingredient_ids:
            hits.append(
                FinderHit(
                    recipe=recipe,
                    matched=matched,
                    missing=missing,
                    matched_ingredients=len(matched_ingredient_ids),
                    total_ingredients=len(ingredient_ids),
                )
            )

    hits.sort(
        key=lambda hit: (
            hit.to_buy,
            -hit.pantry_coverage,
            hit.recipe.name.casefold(),
        )
    )
    uses_all = [hit for hit in hits if len(hit.matched) == len(terms)]

    unmatched = [
        term.display for term in terms if term.display not in matched_terms_seen
    ]

    page = max(1, int(page or 1))
    page_size = min(50, max(1, int(page_size or 20)))
    start = (page - 1) * page_size
    listed = uses_all if mode == "all" else hits
    return FinderResult(
        any_count=len(hits),
        all_count=len(uses_all),
        items=listed[start : start + page_size],
        unmatched=unmatched,
    )
