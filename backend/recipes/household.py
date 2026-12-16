"""Ingredients every kitchen already has: water from the tap and ice.

The finder and the recipe page count these as in the kitchen whatever the
user typed, so a recipe never shows "water" as something to buy. Only plain
water and ice qualify: "rose water", "coconut water", "soda water" and
"pasta water" name a different thing and stay ordinary ingredients.
"""

import re

from .wording import food_name

_PARENTHETICAL = re.compile(r"\([^)]*\)")
_WORD = re.compile(r"[a-z]+")

_HOUSEHOLD = frozenset({"water", "ice"})

# Words that describe how much water, how hot, or where it comes from, but
# never turn it into a different drink or ingredient.
_QUALIFIERS = frozenset({
    "cube", "cubes", "cubed", "crushed", "cracked", "tray", "trays", "bag",
    "bags", "tap", "drinking", "bottled", "generic", "beverages", "municipal",
    "filtered", "plain", "fresh", "well", "spring", "cold", "cool", "chilled",
    "iced", "hot", "warm", "lukewarm", "tepid", "boiling", "boiled", "very",
    "room", "temperature", "degrees", "degree", "f", "c", "cup", "cups",
    "splash", "to", "cover", "enough", "more", "plus", "if", "as", "needed",
    "or", "and", "at", "divided", "of", "a", "the", "about", "extra",
    "additional", "optional", "for", "soaking", "dissolving",
})


def is_household(text):
    """True when ``text`` names only plain water or ice."""
    text = _PARENTHETICAL.sub(" ", str(text or "").casefold())
    words = set(_WORD.findall(text))
    return bool(words & _HOUSEHOLD) and words <= _HOUSEHOLD | _QUALIFIERS


def household_line(raw_text, ingredient_name):
    """True when a recipe line is plain water or ice, both in the recipe's
    words and in the food it was matched to: a "rose water" line matched to
    bottled water is not."""
    return is_household(ingredient_name) and is_household(
        food_name(raw_text) or ingredient_name
    )
