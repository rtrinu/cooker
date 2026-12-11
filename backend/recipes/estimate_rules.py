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
# A seasoning counts only when it is the food itself: the last words of the
# name's head ("Kosher salt", "Spices, cinnamon, ground"), never a qualifier
# ("Butter, without salt", "coconut milk ... and water").
_NEGLIGIBLE_END = re.compile(
    r"\b("
    r"salt|water|ice|ice cubes|baking soda|baking powder|cream of tartar|"
    + "|".join(re.escape(word) for word in _HERBS_AND_SPICES)
    + r")$"
)
# Waters that carry calories.
_CALORIC_WATER = re.compile(r"\b(coconut|tonic|vitamin|flavou?red)\s+water$")
# Pepper the seasoning, not the vegetable.
_PEPPER = re.compile(r"\b(black|white|ground)\s+pepper(corns?)?$|^pepper(corns?)?$")
_VEGETABLE_PEPPER = re.compile(
    r"\b(bell|sweet|jalape[nñ]o|poblano|serrano|anaheim|banana|habanero)\b|\bchil[ei]s?\b(?!\s+(powder|flakes|seasoning))"
    r"|\b(red|green|yellow|orange)\s+peppers?\b(?!\s+flakes)"
)
# Words that make the head describe something else ("salt pork", "boiled
# with cinnamon", "rinsed in tap water").
_QUALIFIER = re.compile(r"\b(with|without|in|rinsed|drained|packed|added|cured|boiled|cooked|pork)\b")
_BOTH = re.compile(r"\s+(?:and|or|&)\s+")
# USDA groups that put the food second: "Spices, cinnamon, ground".
_WRAPPERS = frozenset({"spices", "spice", "seasoning", "seasonings", "leavening agents", "leavening agent"})
_SEASONING_AMOUNT = re.compile(r"\b(to taste|pinch|dash)\b")
_SEASONING_END = re.compile(r"\b(powder|seasoning|spice|pepper|flakes)$")


def _text(name, context=""):
    return " ".join(f"{name or ''} {context or ''}".casefold().split())


def _head(name):
    """The words naming the food: before the first comma, past USDA wrappers."""
    text = re.sub(r"\([^)]*\)", " ", str(name or "").casefold())
    parts = [" ".join(part.split()) for part in text.split(",")]
    head = parts[0]
    if head in _WRAPPERS and len(parts) > 1:
        head = parts[1]
    return head


def _seasoning(part):
    if not part or _VEGETABLE_PEPPER.search(part) or _QUALIFIER.search(part):
        return False
    if _CALORIC_WATER.search(part):
        return False
    return bool(_NEGLIGIBLE_END.search(part) or _PEPPER.search(part))


def is_negligible(name, context=""):
    """Whether a line adds so little that a small kcal cap covers it."""
    head = _head(name)
    parts = _BOTH.split(head)
    if all(_seasoning(part) for part in parts):
        return True
    return bool(
        len(parts) == 1
        and _SEASONING_AMOUNT.search(_text(name, context))
        and _SEASONING_END.search(head)
        and not _VEGETABLE_PEPPER.search(head)
        and not _QUALIFIER.search(head)
    )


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


# A line that names cooking fat but gives no amount ("Olive oil", "butter")
# is assumed to use 1-3 tablespoons (14-42 g). The rule's name is shown, so
# the assumption is visible on the panel.
ASSUMED_FAT = AmountRule("assumed 1-3 tbsp", re.compile(r"$^"), grams_low=14, grams_high=42)
_FAT = re.compile(r"\b(oils?|butter|lard|ghee|grease|drippings|shortening)$")
_NOT_FAT = re.compile(r"\b(peanut|nut|almond|cashew|apple|fruit|cocoa|shea|seed)\s+butters?$")

# Fresh herbs and spice mixes listed without an amount are a garnish or a
# seasoning: a few kcal. With an amount they are measured like any food.
_GARNISH_HERB = re.compile(
    r"\b(parsley|cilantro|coriander leaves|chives|dill|mint|basil(?: leaves)?|"
    r"herbs|herbes de provence|spices|chil[il]i flakes|cayenne(?: pepper)?|"
    r"peppercorns|vanilla(?: bean)?|cinnamon sticks?|oregano leaves)$"
)


# Flavourings and toppings listed without an amount ("juice of 1 lemon",
# "Fish sauce", "Powdered sugar") are used in small amounts; their amount
# barely moves the total, so a small labelled range stands in for it.
ASSUMED_FLAVOURING = AmountRule("assumed flavouring (up to 3 tbsp)", re.compile(r"$^"), grams_low=0, grams_high=45)
# A coat of cooking spray: a few sprays is about a gram of oil, a generous
# coat about a teaspoon.
ASSUMED_SPRAY = AmountRule("assumed spray (up to 1 tsp)", re.compile(r"$^"), grams_low=0, grams_high=5)
_SPRAY = re.compile(r"\bsprays?\b")
ASSUMED_TOPPING = AmountRule("assumed topping (up to 1 tbsp)", re.compile(r"$^"), grams_low=0, grams_high=15)
_FLAVOURING = re.compile(
    r"^(?:fresh\s+)?(?:lemons?|limes?)$|\bjuices?\b|\bvinegar$|\btabasco\b|"
    r"\b(?:hot|fish|soy|oyster)\s+sauce$|\bworcestershire\b|\bmustard$|\bcapers$|\bteas?$"
)
_TOPPING = re.compile(
    r"^(?:(?:powdered|icing|confectioners'?|vanilla|cinnamon)\s+sugar|"
    r"sugars?,\s*(?:powdered|cinnamon|vanilla)|sprinkles|sesame seeds?)\b"
)


def is_flavouring(name):
    """Whether every part of the name's head is a low-calorie flavouring."""
    parts = _BOTH.split(_head(name))
    return all(_FLAVOURING.search(part) for part in parts)


def is_spray(name):
    """Whether the name is a cooking spray."""
    return bool(_SPRAY.search(str(name or "").casefold()))


def is_topping(name):
    """Whether the name is a small sweet or seed topping."""
    return bool(_TOPPING.match(" ".join(str(name or "").casefold().split())))


def is_cooking_fat(name):
    """Whether every part of the name's head is a cooking fat."""
    parts = _BOTH.split(_head(name))
    return all(_FAT.search(part) and not _NOT_FAT.search(part) for part in parts)


# Grated peel or zest is a few grams; candied peel is a sweet in its own right.
_PEEL = re.compile(r"\b(zest|peels?|rinds?)\b")


def is_garnish_herb(name):
    """Whether every part of the name's head is a herb, spice mix or zest."""
    head = _head(name)
    if _PEEL.search(head) and "candied" not in head:
        return True
    parts = [part for part in re.split(r"\s*(?:,|/|\band\b|\bor\b|&)\s*", _head(name)) if part]
    return bool(parts) and all(_GARNISH_HERB.search(part) for part in parts)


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
