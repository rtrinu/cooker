"""Pictures for recipes, so a cook can guess what the dish will look like.

Two kinds, never mixed up on the page:

* ``recipe``: a photo of this very recipe. Only the USDA Team Nutrition
  cards have one (public domain, listed in ``data/usda_photos.json`` by the
  card's source id).
* ``example``: a freely licensed photo of the *kind* of dish, from the
  Wikimedia Commons category of the Wikipedia article the recipe name ends
  in ("Easy Banana Bread" -> Banana bread). No photo goes to two recipes:
  each recipe takes the next unused photo of its dish, then of a broader
  dish ("bread"), and goes without when those run out.

``fetch_dish_photos`` finds the article for each common name ending
(``data/dish_photos.json``); ``fetch_photo_pools`` lists each article's
Commons photos (``data/dish_pools.json``) and their credits
(``data/photo_files.json``); ``assign_photos`` reads the files, so
assigning needs no network.

A name ending only counts if its article reads as a dish or drink (the short
description says so) and is not a plant, an animal or a list; a recipe whose
name matches nothing keeps no picture rather than a wrong one.
"""

import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import unquote

DATA = Path(__file__).resolve().parent / "data"
DISH_PHOTOS = DATA / "dish_photos.json"
USDA_PHOTOS = DATA / "usda_photos.json"
DISH_POOLS = DATA / "dish_pools.json"
PHOTO_FILES = DATA / "photo_files.json"
PHOTO_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp")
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

# Articles a name ending reached that are not a dish to show (checked by
# hand): methods, meals, tools, ingredients, drinks whose photos are of
# bottles and signs, and loose matches ("magic cake" -> cannabis edible).
BLOCKED_ARTICLES = {
    "Baking", "Breakfast", "Dinner", "Dessert", "Snack", "Side dish", "Sauce",
    "Hors d'oeuvre", "Cannabis edible", "Dog food", "Baby food", "Frying pan",
    "Sticker", "Snaps", "Seasoning", "Spice", "Sugar", "Marination",
    "Taffy (candy)", "Liquor", "Liqueur", "Loaf", "Purée", "Skewer", "Wine",
    "Beer", "Rum", "Vodka", "Coffee", "Tea", "Chocolate", "Potato",
    "Ontbijtkoek", "Finnish bread", "Hodu-gwaja", "Buko pie",
    "Avocado and milk in ice", "Tablet (confectionery)", "Snack cake",
    "Leblebi", "Lettuce sandwich", "Nut roll", "Chicken mull", "Stir frying",
    "Icing (food)", "Cocktail",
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


def load_dishes():
    """Name ending -> dish article, without the blocked articles."""
    return {
        term: dish
        for term, dish in load(DISH_PHOTOS).items()
        if not term.startswith("_") and dish["article"] not in BLOCKED_ARTICLES
    }


def load(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def file_name(file_page):
    """``https://commons.../wiki/File:A_b.jpg`` -> ``A_b.jpg``."""
    return unquote(file_page.rsplit("File:", 1)[-1]).replace(" ", "_")


SMALL_WORDS = {"and", "of", "the", "with", "a", "au", "de", "la", "le", "en", "in", "food", "dish", "dessert", "drink", "cocktail", "confection", "confectionery", "candy", "primal", "cut"}


def _plain(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z]+", " ", text.casefold())


def names_dish(article, name):
    """Whether a photo's file name names the dish: every main word of the
    article (its first five letters, so "lasagne" counts for Lasagna) is in
    it. Commons categories also hold photos of ingredients, shops and
    people; their names rarely carry every word."""
    title = re.sub(r"\(.*?\)", "", article)
    words = [w for w in _plain(title).split() if w not in SMALL_WORDS and len(w) > 1]
    if not words:
        words = _plain(title).split()
    plain = _plain(name)
    return all(word[:5] in plain for word in words)


def dish_pool(article, pool):
    """The article's lead photo, then the photos whose names name the dish."""
    return pool[:1] + [name for name in pool[1:] if names_dish(article, name)]


def plan(recipes, dishes, pools, usable=None):
    """Pick one photo per recipe, never the same photo twice.

    ``recipes`` is ``(id, name)`` pairs, taken in that order; ``dishes`` maps
    a name ending to its article; ``pools`` maps an article to its Commons
    file names. With ``usable``, only those files are handed out. Returns
    ``{recipe_id: (article, file)}``.
    """
    used = set()
    filtered = {}
    position = {}
    chosen = {}
    for recipe_id, name in recipes:
        for term in dish_terms(name):
            dish = dishes.get(term)
            if not dish:
                continue
            article = dish["article"]
            if article not in filtered:
                filtered[article] = dish_pool(article, pools.get(article) or [])
            pool = filtered[article]
            index = position.get(article, 0)
            while index < len(pool) and (pool[index] in used or (usable is not None and pool[index] not in usable)):
                index += 1
            position[article] = index
            if index < len(pool):
                used.add(pool[index])
                chosen[recipe_id] = (article, pool[index])
                break
    return chosen


BLANK = {
    "photo_url": "",
    "photo_kind": "",
    "photo_subject": "",
    "photo_credit": "",
    "photo_license": "",
    "photo_page_url": "",
}


def usda_photo(recipe, usda):
    card = usda.get(recipe.source_id) if recipe.source == "usda-team-nutrition" else None
    if not card:
        return None
    return {
        "photo_url": card["image"],
        "photo_kind": "recipe",
        "photo_subject": recipe.name,
        "photo_credit": "USDA Team Nutrition",
        "photo_license": "Public domain",
        "photo_page_url": USDA_PAGE,
    }


def example_photo(article, info):
    return {
        "photo_url": info["image"],
        "photo_kind": "example",
        "photo_subject": article,
        "photo_credit": info.get("artist", "")[:300],
        "photo_license": info.get("license", "")[:100],
        "photo_page_url": info["file_page"],
    }
