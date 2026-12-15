"""How a recipe line names its food, in the recipe's own words.

Lines are matched to USDA foods for nutrition, and USDA names read like a
database ("Sugars, granulated", "Egg, whole, raw, fresh"). A recipe page shows
the source's wording instead: the line from the food's name onwards, so
"2 large eggs, beaten" reads "eggs, beaten" beside its quantity, and notes such
as "to taste" or "(about 1 pound total)" stay.
"""

import re

from .openrecipearchive import parse_ingredient

# "2 (12 ounce) bottles beer": the parser leaves the container on the name.
CONTAINER = re.compile(
    r"^(?:bottles?|cans?|tins?|jars?|boxe?s?|packages?|pkgs?\.?|packets?|"
    r"envelopes?|containers?|cartons?|bags?|sticks?|tubs?|tubes?)\s+(?:of\s+)?",
    re.IGNORECASE,
)


def _without_container(name):
    bare = CONTAINER.sub("", name, count=1)
    return bare if bare.strip() else name


def food_name(raw_text):
    """The bare food a line names ("2 large eggs, beaten" -> "eggs"), or ""."""
    raw = " ".join(str(raw_text or "").split())
    parsed = parse_ingredient(raw) if raw else None
    return _without_container(parsed[1].strip().rstrip(",; ")) if parsed else ""


def display_name(raw_text, fallback=""):
    """The food as the line words it, or ``fallback`` with no wording kept."""
    raw = " ".join(str(raw_text or "").split())
    if not raw:
        return fallback
    parsed = parse_ingredient(raw)
    if parsed is None:
        return raw.rstrip(",; ")
    quantity, name, _ = parsed
    name = name.strip()
    start = raw.casefold().find(name.casefold()) if name else -1
    if start >= 0:
        return _without_container(raw[start:].rstrip(",; ")) or fallback
    # The parser rewrote the name; keep the whole line when it has no amount.
    return (name if quantity else raw).rstrip(",; ") or fallback
