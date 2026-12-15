"""Persist recipes extracted from Team Nutrition PDFs.

:func:`recipes.pdf.parse_pdf` returns plain dictionaries; this module is the
only place that turns them into rows. A recipe's slug is its identity key, so
re-importing the same card updates the recipe instead of duplicating it.

Ingredient names go through :mod:`recipes.matching` against the nutrition-
bearing part of the USDA import. A card name that matches an existing
ingredient is folded into that ingredient's ``aliases`` so the next import is
an exact hit; a card name that matches nothing is created on its own, because a
recipe is more useful with an unresolved nutrition line than with a missing
ingredient.

Nutrition is always computed from the ingredient lines, so every recipe is
measured the same way. When a card prints a "Nutrients Per Serving" panel, the
values are stored as a ``NutritionReference`` and used as ground truth by
``validate_nutrition``; they are not served as the recipe's figure.
"""

from collections import namedtuple

from django.db import transaction
from django.utils.text import slugify

from .diet import DIET_UPDATE_FIELDS, apply_diet
from .directions import directions_text
from .matching import IngredientIndex
from .models import (
    NUTRIENT_FIELDS,
    Ingredient,
    Nutrition,
    NutritionReference,
    Recipe,
    RecipeIngredient,
)
from .nutrition import apply_line_conversions, compute
from .pdf import split_quantity

NAME_MAX_LENGTH = Ingredient._meta.get_field("name").max_length
QUANTITY_MAX_LENGTH = RecipeIngredient._meta.get_field("quantity_text").max_length

RecipeResult = namedtuple(
    "RecipeResult",
    ("created", "name", "slug", "ingredients", "unresolved", "unmatched"),
)


def slug_for(title):
    """Slug for ``title``, keeping distinct titles with the same slug apart.

    A slug already used by a recipe with the same title is *that* recipe, so a
    re-import lands on the same row. Only a slug claimed by a different title
    gets a numeric suffix.
    """
    base = slugify(title) or "recipe"
    slug = base
    index = 2
    while Recipe.objects.filter(slug=slug).exclude(name=title).exists():
        slug = f"{base}-{index}"
        index += 1
    return slug


def normalize_name(name):
    """Ingredient name with USDA's footnote marker and stray spacing removed."""
    text = " ".join(str(name or "").split())
    text = text.lstrip("*").strip()
    return text[:NAME_MAX_LENGTH].rstrip()


def _add_alias(ingredient, alias):
    """Append ``alias`` to an ingredient's alias list if it is new.

    Card names are recorded so a later import of the same card is an exact
    match, which is how the curated alias list grows without a hand-edited
    file.
    """
    alias = normalize_name(alias)
    if not alias or alias == ingredient.name:
        return
    aliases = list(ingredient.aliases or [])
    if any(str(existing).casefold() == alias.casefold() for existing in aliases):
        return
    aliases.append(alias)
    ingredient.aliases = aliases
    ingredient.save(update_fields=["aliases"])


def _resolve(name, index):
    """Return ``(ingredient, matched)`` for a card ``name``.

    A match against an existing ingredient records the card wording as an
    alias and reports ``matched`` True. A name with no match is created fresh
    and reported False so the caller can list it for a human to alias.
    """
    normalized = normalize_name(name)
    if not normalized:
        return None, True
    match = index.match(normalized)
    if match is not None:
        _add_alias(match.ingredient, normalized)
        return match.ingredient, True
    # A recipe can list the same ingredient twice ("salt" in the sauce and in
    # the dough). The index is built once per recipe, so register each new row
    # as it is created instead of failing the second line on the unique name.
    ingredient, _ = Ingredient.objects.get_or_create(name=normalized)
    index.by_name.setdefault(normalized, ingredient)
    index.by_casefold.setdefault(normalized.casefold(), ingredient)
    return ingredient, False


def _ingredient_lines(data):
    """Yield ``(quantity_text, name)`` for each ingredient entry.

    Parsers that already understand a source's ingredient syntax can hand in
    ``{"quantity": ..., "name": ...}`` dictionaries; plain strings keep the
    Team Nutrition card splitter used by the PDF importer.
    """
    for line in data.get("ingredients") or []:
        if isinstance(line, dict):
            quantity = " ".join(str(line.get("quantity") or "").split())
            name = " ".join(str(line.get("name") or "").split())
            if not name:
                continue
            yield quantity[:QUANTITY_MAX_LENGTH], name[:NAME_MAX_LENGTH]
            continue
        text = " ".join(str(line).split())
        if not text:
            continue
        quantity, name = split_quantity(text)
        if not name:
            quantity, name = "", text
        yield quantity[:QUANTITY_MAX_LENGTH], name


def _source_nutrition(data):
    """The printed panel as a NutritionReference-ready dict, or None.

    Only the five tracked fields are read; a card with no calorie line is
    treated as having no panel, because calories are the anchor of the panel.
    The published panel is always computed, so these values are kept beside it
    as ground truth for validation, not served as the recipe's nutrition.
    """
    nutrients = data.get("nutrients") or {}
    if "kcal" not in nutrients:
        return None
    return {field: float(nutrients.get(field) or 0.0) for field in NUTRIENT_FIELDS}


METADATA_FIELDS = (
    "source",
    "source_id",
    "source_title",
    "source_year",
    "license",
    "attribution",
    "collection",
    "category",
    "cuisine",
    "contributor",
    "source_url",
)


def save_recipe(data, slug=None, dry_run=False, metadata=None):
    """Create or update the recipe described by a parsed recipe dictionary."""
    title = " ".join(str(data.get("title") or "").split()) or "Untitled recipe"
    recipe_slug = slugify(slug) if slug else slug_for(title)
    recipe_slug = recipe_slug or "recipe"
    # Keep an unknown yield unknown. Coercing it to 1 would label a whole
    # dish's calories as a single serving.
    servings = data.get("servings")
    serving_size = " ".join(str(data.get("serving_size") or "").split())
    directions = directions_text(data.get("directions"))
    lines = list(_ingredient_lines(data))
    source_nutrition = _source_nutrition(data)

    if dry_run:
        return RecipeResult(
            not Recipe.objects.filter(slug=recipe_slug).exists(),
            title,
            recipe_slug,
            len(lines),
            [],
            [],
        )

    index = IngredientIndex()
    with transaction.atomic():
        recipe, created = Recipe.objects.get_or_create(
            slug=recipe_slug,
            defaults={"name": title},
        )
        recipe.name = title
        recipe.servings = servings
        recipe.serving_size = serving_size
        recipe.prep_mins = data.get("prep_mins")
        recipe.cook_mins = data.get("cook_mins")
        recipe.directions = directions
        recipe.tags = [str(tag)[:80] for tag in (data.get("tags") or [])][:50]
        for field in METADATA_FIELDS:
            if metadata and field in metadata:
                setattr(recipe, field, str(metadata[field] or "")[: recipe._meta.get_field(field).max_length])
        recipe.save()

        RecipeIngredient.objects.filter(recipe=recipe).delete()
        rows = []
        pairs = []
        unmatched = []
        for position, (quantity, name) in enumerate(lines, start=1):
            ingredient, matched = _resolve(name, index)
            if ingredient is None:
                continue
            if not matched:
                unmatched.append((normalize_name(name), quantity))
            row = RecipeIngredient.objects.create(
                recipe=recipe,
                ingredient=ingredient,
                quantity_text=quantity,
                raw_text=normalize_name(name),
                position=position,
            )
            rows.append(row)
            # The card wording carries preparation and shape clues ("penne",
            # "sliced") that the canonical USDA name may not, so it is the
            # context for choosing between that food's household measures.
            pairs.append((ingredient, quantity, normalize_name(name)))

        apply_diet(recipe, [name for _, name in lines])
        recipe.save(update_fields=DIET_UPDATE_FIELDS)

        # Every recipe is measured from its ingredients, including one that
        # prints its own panel. The printed values become the reference that
        # validate_nutrition scores this calculation against.
        if source_nutrition is not None:
            NutritionReference.objects.update_or_create(
                recipe=recipe, defaults=source_nutrition
            )
        else:
            NutritionReference.objects.filter(recipe=recipe).delete()

        computed = compute(pairs, servings)
        # Store the mass behind every line, including lines whose nutrition is
        # missing: the conversion is still useful for display and for auditing
        # which ingredient data would unlock the line.
        if rows:
            fields = apply_line_conversions(computed, rows)
            RecipeIngredient.objects.bulk_update(rows, fields)

        if computed.lines_used and computed.totals["kcal"] > 0:
            # A partial sum can only undercount the dish, so it is stored and
            # presented as a lower bound rather than as the final figure. A
            # sum of zero means only salt, water or spices converted; that is
            # not an estimate of the dish, so no panel is published. With no
            # serving count the panel holds the whole recipe: no portion size
            # is guessed.
            Nutrition.objects.update_or_create(
                recipe=recipe,
                defaults={
                    **computed.per_serving,
                    "method": "computed",
                    "lines_used": computed.lines_used,
                    "lines_total": computed.lines_total,
                    "weight_g": computed.weight_g,
                    "confidence": computed.confidence,
                    "warnings": computed.warnings,
                },
            )
        else:
            Nutrition.objects.filter(recipe=recipe).delete()

    return RecipeResult(
        created,
        title,
        recipe_slug,
        len(lines),
        computed.unresolved,
        unmatched,
    )


def load_aliases(mapping):
    """Attach ``{card_name: usda_name}`` entries as ingredient aliases.

    The value names an existing USDA ingredient; the key is the card wording
    to fold into its alias list. A value that matches no ingredient is
    returned so the caller can report it rather than fail silently.
    """
    missing = []
    for card_name, usda_name in mapping.items():
        target = Ingredient.objects.filter(name=usda_name).first()
        if target is None:
            missing.append(usda_name)
            continue
        _add_alias(target, card_name)
    return missing


def reset_recipes():
    """Delete imported recipes and the junk ingredients they created.

    USDA rows are kept: an ingredient that carries nutrition is the import's
    ground truth. Only nutritionless, measureless ingredients -- the ones a
    card import invented for a name it could not match -- are removed, and
    only once no recipe refers to them.
    """
    Recipe.objects.all().delete()
    junk = (
        Ingredient.objects.filter(nutrition__isnull=True, measures__isnull=True)
        .filter(recipeingredient__isnull=True)
        .distinct()
    )
    removed = junk.count()
    junk.delete()
    return removed
