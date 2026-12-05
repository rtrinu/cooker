"""Stated kitchen rules for lines a recipe card cannot measure exactly.

Every value here is a named rule a reader can see on the recipe page ("frying
oil", "standard weight ±15%"), not a hidden fudge. The range engine in
``nutrition_ranges`` uses them to turn a vague line into an honest low-high
span instead of dropping it:

* negligible lines (salt, water, dried herbs) add at most a few kcal;
* amount rules say how much of a listed ingredient ends up in the dish, such
  as the share of frying oil a fried food absorbs;
* margins widen grams that came from a standard kitchen weight;
* portions estimate a serving count when the recipe gives none.
"""

import re
from dataclasses import dataclass

# kcal a negligible line may add to the top of a range.
NEGLIGIBLE_KCAL_CAP = 5.0

# ± share applied to grams from a standard kitchen weight or an ambiguous
# USDA measure.
STANDARD_MARGIN = 0.15
AMBIGUOUS_MARGIN = 0.10

_HERBS_AND_SPICES = (
    "oregano", "basil", "thyme", "rosemary", "sage", "tarragon", "dill weed",
    "marjoram", "bay leaf", "bay leaves", "cumin", "paprika", "cinnamon",
    "nutmeg", "chili powder", "chile powder", "cayenne", "turmeric",
    "coriander", "curry powder", "allspice", "cloves", "garlic powder",
    "onion powder", "italian seasoning", "red pepper flakes",
    "crushed red pepper", "celery seed", "fennel seed", "mustard seed",
    "dry mustard", "ground mustard", "ground ginger", "cardamom", "saffron",
    "poultry seasoning", "seasoning salt", "vanilla extract",
)
_NEGLIGIBLE = re.compile(
    r"\b("
    r"salt|water|ice|ice cubes|baking soda|baking powder|cream of tartar|"
    + "|".join(re.escape(word) for word in _HERBS_AND_SPICES)
    + r")\b"
)
# Pepper the seasoning, not the vegetable.
_PEPPER = re.compile(r"\b(black|white|ground)\s+pepper(corns?)?\b|^pepper$")
_VEGETABLE_PEPPER = re.compile(
    r"\b(bell|sweet|jalape[nñ]o|poblano|serrano|anaheim|banana|habanero)\b|\bchil[ei]s?\b(?!\s+(powder|flakes|seasoning))"
    r"|\b(red|green|yellow|orange)\s+peppers?\b(?!\s+flakes)"
)
_SEASONING_AMOUNT = re.compile(r"\b(to taste|pinch|dash)\b")
_SEASONING_WORD = re.compile(r"\b(powder|seasoning|spice|pepper|flakes)\b")


def _text(name, context=""):
    return " ".join(f"{name or ''} {context or ''}".casefold().split())


def is_negligible(name, context=""):
    """Whether a line adds so little that a small kcal cap covers it."""
    name_text = " ".join(str(name or "").casefold().split())
    text = _text(name, context)
    if _VEGETABLE_PEPPER.search(name_text):
        return False
    if _NEGLIGIBLE.search(name_text) or _PEPPER.search(name_text):
        return True
    return bool(_SEASONING_AMOUNT.search(text) and _SEASONING_WORD.search(name_text))


@dataclass(frozen=True)
class AmountRule:
    """How much of a listed ingredient ends up in the dish.

    A share rule multiplies the converted grams (frying oil mostly stays in
    the pan). Fixed grams apply when the line gives no amount at all.
    """

    name: str
    pattern: re.Pattern
    grams_low: float | None = None
    grams_high: float | None = None
    share_low: float | None = None
    share_high: float | None = None


AMOUNT_RULES = (
    AmountRule(
        "frying oil",
        re.compile(r"\bfor (deep[- ])?frying\b|\bto fry\b|\bfor deep[- ]fat frying\b"),
        grams_low=15,
        grams_high=45,
        share_low=0.10,
        share_high=0.20,
    ),
    AmountRule(
        "greasing",
        re.compile(r"\bfor greasing\b|\bgrease the\b|\bfor the pan\b|\bto coat the pan\b"),
        grams_low=0,
        grams_high=14,
    ),
    AmountRule(
        "garnish",
        re.compile(r"\bfor garnish\b|\bto garnish\b|\bto serve\b"),
        grams_low=0,
        grams_high=10,
    ),
)


def amount_rule_for(name, context=""):
    """The first amount rule the line's wording matches, or None."""
    text = _text(name, context)
    for rule in AMOUNT_RULES:
        if rule.pattern.search(text):
            return rule
    return None


@dataclass(frozen=True)
class Portion:
    """A typical serving of one kind of dish, in grams."""

    low_g: float
    high_g: float


# Checked in order against the recipe title; the first keyword wins.
PORTIONS = (
    (re.compile(r"\b(bread|loaf|rolls?|buns?)\b"), Portion(40, 60)),
    (re.compile(r"\b(cookies?|biscuits?|muffins?|brownies?|bars?)\b"), Portion(30, 60)),
    (re.compile(r"\b(cakes?|pies?|tarts?|cobbler|crisp)\b"), Portion(80, 130)),
    (re.compile(r"\b(soups?|stews?|chil[ei]|chowder|gumbo|broth)\b"), Portion(300, 450)),
    (re.compile(r"\bsalads?\b"), Portion(150, 300)),
    (re.compile(r"\b(sauces?|dressings?|dips?|salsa|gravy|spread)\b"), Portion(30, 60)),
    (re.compile(r"\b(drinks?|smoothies?|punch|shakes?|lemonade)\b"), Portion(240, 360)),
)
MAIN_PORTION = Portion(280, 420)


def portion_for(title):
    """Typical serving for a dish called ``title``; a main course by default."""
    text = str(title or "").casefold()
    for pattern, portion in PORTIONS:
        if pattern.search(text):
            return portion
    return MAIN_PORTION
