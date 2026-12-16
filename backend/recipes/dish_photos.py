"""Pictures for recipes, so a cook can guess what the dish will look like.

Two kinds, never mixed up on the page:

* ``recipe``: a photo of this very recipe. Only the USDA Team Nutrition
  cards have one (public domain, listed in ``data/usda_photos.json`` by the
  card's source id).
* ``example``: a freely licensed photo of the *kind* of dish, the lead image
  of the Wikipedia article the recipe name ends in ("Easy Banana Bread" ->
  Banana bread). ``fetch_dish_photos`` looks the common name endings up once
  and keeps the answers in ``data/dish_photos.json``; ``assign_photos`` reads
  both files, so assigning needs no network.

A name ending only counts if its article reads as a dish or drink (the short
description says so) and is not a plant, an animal or a list; a recipe whose
name matches nothing keeps no picture rather than a wrong one.
"""

import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
DISH_PHOTOS = DATA / "dish_photos.json"
USDA_PHOTOS = DATA / "usda_photos.json"
USDA_PAGE = "https://www.fna.usda.gov/tn/recipes-healthy-kids-cookbook-homes"

# What a dish's short description says: "Baked dessert", "Italian pasta dish".
FOOD_WORDS = re.compile(
    r"\b(?:dish|dishes|food|foods|cake|cakes|bread|breads|dessert|soup|salad|"
    r"sauce|cookie|biscuit|pastry|pastries|drink|beverage|cocktail|"
    r"confection|confectionery|snack|condiment|baked|dumpling|pasta|noodle|"
    r"noodles|sandwich|meal|stew|candy|pie|spread|dip|pudding|porridge|"
    r"curry|casserole|breakfast|brunch|appetizer|side|flatbread|pancake|"
    r"preserve|jam|frosting|icing|sweet|sweets|fried|roasted|grilled|"
    r"smoked|cured|cut of|meat cut|seasoning|dressing|liqueur|punch|tart|"
    r"quickbread|soups|confections)\b",
    re.I,
)
# Articles about a thing rather than a dish made of it.
NOT_A_DISH = re.compile(
    r"\b(?:species|genus|plant|cultivar|animal|bird|breed|tree|list of|"
    r"company|brand|restaurant|album|song|film|band|novel|television)\b",
    re.I,
)

# Name endings whose plain article is a disambiguation page, a plant or a
# cooking method: the dish article to use instead (checked by hand).
ARTICLES = {
    "brownies": "Chocolate brownie",
    "brownie": "Chocolate brownie",
    "chili": "Chili con carne",
    "salsa": "Salsa (food)",
    "cobbler": "Cobbler (food)",
    "burgers": "Hamburger",
    "burger": "Hamburger",
    "frosting": "Icing (food)",
    "icing": "Icing (food)",
    "crisp": "Crisp (dessert)",
    "crumble": "Crumble",
    "coffee cake": "Coffee cake (American)",
    "sliders": "Slider (sandwich)",
    "chicken wings": "Buffalo wing",
    "buffalo wings": "Buffalo wing",
    "stir-fry": "Stir frying",
    "stir fry": "Stir frying",
    "cocktail": "Cocktail",
    "punch": "Punch (drink)",
    "martini": "Martini (cocktail)",
    "dressing": "Salad dressing",
    "salad dressing": "Salad dressing",
    "pot roast": "Pot roast",
    "salmon": "Salmon as food",
    "shrimp": "Shrimp and prawn as food",
}

ROMAN = re.compile(r"\s+(?:i{1,3}|iv|v|vi{1,3})$")
STOP_START = {"and", "or", "with", "of", "the", "a", "my", "our"}


def _head(name):
    """The dish part of a name: before "with ...", "- ...", brackets."""
    text = re.sub(r'["“”]', "", str(name or ""))
    text = re.sub(r"\(.*?\)|\[.*?\]", "", text)
    text = re.split(
        r"\s+(?:with|in|on|over|for|from|served|topped)\s+|\s+-\s+|:",
        text,
        maxsplit=1,
        flags=re.I,
    )[0]
    text = re.sub(r"[®™]", "", text).strip(" ,.!").casefold()
    text = re.sub(r"\s+recipe$", "", text)
    return ROMAN.sub("", text)


def dish_terms(name):
    """Name endings to look a photo up by, longest first.

    ``"Grandma's Easy Banana Bread II"`` gives ``"easy banana bread"``,
    ``"banana bread"`` and ``"bread"``.
    """
    words = re.findall(r"[a-zà-ÿ'’-]+", _head(name))
    terms = []
    for size in (3, 2, 1):
        if len(words) >= size:
            term = " ".join(words[-size:])
            if term.split()[0] not in STOP_START and term not in terms:
                terms.append(term)
    return terms


def is_dish(description):
    description = description or ""
    return bool(FOOD_WORDS.search(description)) and not NOT_A_DISH.search(description)


def load(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def photo_for(recipe, dishes, usda):
    """The photo fields for ``recipe``, or blanks when nothing fits."""
    card = usda.get(recipe.source_id) if recipe.source == "usda-team-nutrition" else None
    if card:
        return {
            "photo_url": card["image"],
            "photo_kind": "recipe",
            "photo_subject": recipe.name,
            "photo_credit": "USDA Team Nutrition",
            "photo_license": "Public domain",
            "photo_page_url": USDA_PAGE,
        }
    for term in dish_terms(recipe.name):
        dish = dishes.get(term)
        if dish:
            return {
                "photo_url": dish["image"],
                "photo_kind": "example",
                "photo_subject": dish["article"],
                "photo_credit": dish.get("artist", "")[:300],
                "photo_license": dish.get("license", "")[:100],
                "photo_page_url": dish["file_page"],
            }
    return {
        "photo_url": "",
        "photo_kind": "",
        "photo_subject": "",
        "photo_credit": "",
        "photo_license": "",
        "photo_page_url": "",
    }
