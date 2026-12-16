"""Parse the Kaggle "Extended Recipes Dataset: 64K Dishes" CSV.

The dataset is ``wafaaelhusseini/extended-recipes-dataset-64k-dishes``, an
annotated copy of ``prashantsingh001/recipes-dataset-64k-dishes``. Kaggle lists
both as CC0, but neither names where the recipes came from, and the text reads
like a scrape of a commercial recipe site. The licence stored on each recipe
therefore says the claim is unverified instead of calling the rows public
domain; see ``DATA_LICENSES.md``.

Only the recipe text is used: title, category, description, ingredient lines
and directions. The added annotations (cuisine, diet flags, estimated times,
difficulty, health score) are rule-generated and often wrong: a plate of air
fryer potato slices is tagged with eight cuisines, Korean and Greek among them.
They are ignored rather than shown as facts. A recipe's cuisine comes from its
category names instead ("Mexican Main Dishes"), by
:func:`recipes.cuisines.cuisine_for_categories`.

The 62k rows hold about 25k distinct recipes, because the source lists one
recipe under every category it appears in. :func:`merge_rows` folds those
copies into one recipe and keeps every category as a tag.
"""

import hashlib
import json
import re
from collections import namedtuple

from .titles import unquote_name
from .openrecipearchive import (
    SLUG_MAX_LENGTH,
    TITLE_MAX_LENGTH,
    ParsedIngredient,
    parse_ingredient,
    parse_servings,
)

SOURCE = "kaggle-64k"
COLLECTION = "kaggle-64k"
LICENSE = "unverified: Kaggle CC0 claim"
DATASET_URL = (
    "https://www.kaggle.com/datasets/wafaaelhusseini/"
    "extended-recipes-dataset-64k-dishes"
)
ATTRIBUTION = (
    "Extended Recipes Dataset: 64K Dishes, Wafaa El Husseini (Kaggle, 2025), "
    "built on Recipes Dataset: 64K Dishes by prashantsingh001 (Kaggle). "
    "Kaggle lists the data as CC0, but the original recipe authors are not "
    "named and the licence has not been verified."
)
CATEGORY_MAX_LENGTH = 50

KaggleRecipe = namedtuple(
    "KaggleRecipe",
    (
        "title",
        "slug",
        "source_id",
        "collection",
        "description",
        "ingredients",
        "directions",
        "servings",
        "servings_note",
        "first_instruction",
        "contributor",
        "source_title",
        "source_year",
        "license",
        "attribution",
        "source_url",
        "tags",
        "category",
    ),
)


UNCLOSED_SIZE = re.compile(
    r"\((?P<size>\s*[\d.\s/-]+\s*-?\s*(?:fluid ounces?|fl\.? oz|ounces?|oz|pounds?|"
    r"lbs?|inch(?:es)?|ml|milliliters?|l|liters?|grams?|g|kg))\b(?![^(]*\))",
    re.I,
)


def _balance_brackets(line):
    """Repair an opening bracket the source never closed.

    ``1 (10-ounce can soup`` becomes ``1 (10-ounce) can soup`` so the package
    size is read as a size; a bracket with no size after it
    (``1 ( fresh ginger``) is dropped.
    """
    if line.count("(") <= line.count(")"):
        return line
    line = UNCLOSED_SIZE.sub(lambda match: f"({match.group('size').strip()})", line, count=1)
    surplus = line.count("(") - line.count(")")
    characters = list(line)
    for index in range(len(characters) - 1, -1, -1):
        if surplus > 0 and characters[index] == "(":
            characters[index] = " "
            surplus -= 1
    return " ".join("".join(characters).split())


def _json_list(value):
    """Return the strings in a JSON array cell; anything else is empty."""
    try:
        items = json.loads(value or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(items, list):
        return []
    return [" ".join(str(item).split()) for item in items if str(item).strip()]


def _title(row):
    return " ".join(str(row.get("recipe_title") or "").split())


def recipe_key(row):
    """Identity of a recipe across its category copies: title and ingredients."""
    title = _title(row).casefold()
    ingredients = "\n".join(_json_list(row.get("ingredients_raw")))
    return title, ingredients


def source_id_for(key):
    title, ingredients = key
    digest = hashlib.sha1(f"{title}\n{ingredients}".encode("utf-8")).hexdigest()
    return digest[:16]


def _slug_for(title, source_id):
    base = re.sub(r"[^a-z0-9]+", "-", title.casefold()).strip("-") or "recipe"
    slug = f"k64-{base}"
    if len(slug) <= SLUG_MAX_LENGTH:
        return slug
    return f"{slug[:SLUG_MAX_LENGTH - len(source_id) - 1]}-{source_id}"


def merge_rows(rows):
    """Group rows by :func:`recipe_key`, keeping first-seen order.

    Returns ``[(first_row, categories)]`` where ``categories`` lists every
    distinct category and subcategory the recipe was filed under.
    """
    merged = {}
    for row in rows:
        title, _ = key = recipe_key(row)
        if not title:
            continue
        entry = merged.get(key)
        if entry is None:
            entry = merged[key] = (row, [])
        categories = entry[1]
        for field in ("category", "subcategory"):
            value = " ".join(str(row.get(field) or "").split())
            if value and value not in categories:
                categories.append(value)
    return list(merged.values())


def parse_row(row, categories=None):
    """Convert one CSV row into a :class:`KaggleRecipe`, or None."""
    title = _title(row)
    if not title:
        return None
    ingredients = []
    for line in _json_list(row.get("ingredients_raw")):
        item = parse_ingredient(_balance_brackets(line))
        if item is None or not item[1].strip("() "):
            continue
        quantity, name, _ = item
        # The report and the gram resolver read the source wording as given.
        ingredients.append(ParsedIngredient(quantity, name, line))
    steps = _json_list(row.get("directions_raw"))
    directions = "\n".join(steps)
    if not ingredients or not directions:
        return None

    if categories is None:
        categories = [
            value
            for value in (
                " ".join(str(row.get(field) or "").split())
                for field in ("category", "subcategory")
            )
            if value
        ]
        categories = list(dict.fromkeys(categories))
    description = " ".join(str(row.get("description") or "").split())
    servings, servings_note = parse_servings(f"{title}\n{description}\n{directions}")
    source_id = source_id_for(recipe_key(row))

    return KaggleRecipe(
        title=unquote_name(title)[:TITLE_MAX_LENGTH],
        slug=_slug_for(title, source_id),
        source_id=source_id,
        collection=COLLECTION,
        description=description,
        ingredients=ingredients,
        directions=directions,
        servings=servings,
        servings_note=servings_note,
        first_instruction=steps[0][:240],
        contributor="",
        source_title="Extended Recipes Dataset: 64K Dishes",
        source_year="2025",
        license=LICENSE,
        attribution=ATTRIBUTION,
        source_url=DATASET_URL,
        tags=list(categories),
        category=(categories[0] if categories else "")[:CATEGORY_MAX_LENGTH],
    )
