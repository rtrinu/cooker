"""Nutrition as honest low-high ranges, line by line and per dish.

``nutrition.compute`` gives one number and drops what it can't measure, so a
partial panel is only a lower bound. Here every line ends in one of four
states, and the recipe's status follows from them:

* ``calculated`` -- a reviewed food and a measured weight: low == high;
* ``estimated`` -- a stated rule widened it (standard weight, printed range,
  frying oil, an unconfirmed match whose candidates disagree);
* ``negligible`` -- salt, water, dried herbs: at most a few kcal;
* ``blocked`` -- no food or no weight. One blocked line means the recipe
  shows no figure, because a sum without it describes a smaller dish.

A dish whose kcal range is too wide (high over 1.5x low) is ``insufficient``
too: a range that loose would mislead more than it helps.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass

from .estimate_rules import (
    AMBIGUOUS_MARGIN,
    NEGLIGIBLE_KCAL_CAP,
    STANDARD_MARGIN,
    ASSUMED_FAT,
    ASSUMED_SPRAY,
    ASSUMED_FLAVOURING,
    ASSUMED_TOPPING,
    amount_rule_for,
    is_cooking_fat,
    is_flavouring,
    is_spray,
    is_topping,
    is_garnish_herb,
    is_negligible,
    portion_for,
)
from .models import NUTRIENT_FIELDS, Ingredient, IngredientLink
from .nutrition import best_nutrition
from .links import default_food_name
from .matching import tokenize
from .units import parse_quantity, resolve_grams

Span = tuple[float, float]
Nutrients = dict[str, Span]

MAX_SPREAD = 1.5
# USDA values are averages: a brand or batch differs by about this much, so
# even a measured, reviewed line spans at least ±10%.
DATA_FLOOR = 0.10
# Drained canned beans weigh about 70% of the same cup with its liquid
# (USDA: a cup of canned black beans with liquid 240 g, drained ~170 g).
DRAINED_SHARE = 0.70
DRAINED = re.compile(r"\bdrain", re.I)
# Candidates within this much of the best score count as "could be this".
CANDIDATE_WINDOW = 0.15
# An unconfirmed match scoring below this is too unlike the card to use; above
# it, per-gram values widen by half the score's shortfall from 1 (0.6 -> ±20%).
MIN_MATCH_SCORE = 0.3
# A recipe that says it serves one but weighs more than this probably had
# its serving count defaulted on import.
SINGLE_SERVING_MAX_G = 700


@dataclass(frozen=True)
class LineRange:
    ingredient: str
    quantity: str
    state: str
    rule: str
    grams: Span | None
    nutrients: Nutrients


@dataclass(frozen=True)
class RecipeRanges:
    status: str
    dish: Nutrients
    serving: Nutrients
    servings: Span
    servings_estimated: bool
    weight_g: Span
    lines: tuple[LineRange, ...]


def _zero():
    return {field: (0.0, 0.0) for field in NUTRIENT_FIELDS}


def _negligible(ingredient, quantity_text):
    nutrients = _zero()
    nutrients["kcal"] = (0.0, NEGLIGIBLE_KCAL_CAP)
    return LineRange(ingredient.name, quantity_text, "negligible", "negligible", None, nutrients)


def _blocked(ingredient, quantity_text, reason):
    return LineRange(ingredient.name, quantity_text, "blocked", reason, None, _zero())


def _link(ingredient):
    try:
        return ingredient.link
    except IngredientLink.DoesNotExist:
        return None


def _foods(link):
    """The food(s) a link may mean: the reviewed target, or close candidates."""
    if link.status == "reviewed":
        return [link.target] if link.target else []
    # A line that names a USDA food itself means exactly that food; its
    # near-namesakes are suggestions for review, not alternatives.
    if link.target_id is not None and link.target_id == link.source_id:
        return [link.target]
    # A bare everyday name ("egg") means the everyday food, not its
    # namesakes ("Egg, yolk"); see links.DEFAULT_FOODS.
    if link.target is not None and link.target.name == default_food_name(link.source.name):
        return [link.target]
    rows = sorted(link.candidates or [], key=lambda c: -c["score"])
    if not rows:
        return [link.target] if link.target else []
    top = rows[0]["score"]
    ids = [row["id"] for row in rows if row["score"] >= top - CANDIDATE_WINDOW]
    found = Ingredient.objects.in_bulk(ids)
    foods = [found[i] for i in ids if i in found]
    if link.target and link.target not in foods:
        foods.insert(0, link.target)
    # Alternatives are other rows of the same food ("Avocados, raw, Florida"
    # for "Avocado, Hass"), never another food that scored close ("Oil,
    # avocado", "Spices, celery seed"), and never a row with no calories.
    anchor = _family(foods[0].name) if foods else None
    kept = [
        food for i, food in enumerate(foods)
        if i == 0 or (_family(food.name) == anchor and _has_kcal(food))
    ]
    return kept


def _family(name):
    return tuple(tokenize(str(name).split(",")[0]))


def _has_kcal(food):
    record = best_nutrition(food)
    return record is not None and record.kcal is not None


def _per_gram(foods):
    """Low and high value per gram for each nutrient across ``foods``."""
    low, high = {}, {}
    records = [record for record in (best_nutrition(f) for f in foods) if record is not None]
    if not records:
        return None
    for field in NUTRIENT_FIELDS:
        values = [(getattr(r, field) or 0.0) / r.serving_size_g for r in records]
        low[field], high[field] = min(values), max(values)
    return low, high


def line_range(ingredient: Ingredient, quantity_text: str, context: str) -> LineRange:
    """The low-high nutrients one recipe line contributes, and why."""
    link = _link(ingredient)
    if link is not None and link.status == "negligible":
        return _negligible(ingredient, quantity_text)
    seasoning = is_negligible(ingredient.name, context)
    # A reviewed link is measured like any food; the name rule only covers
    # what review hasn't settled, or a seasoning with no usable amount.
    if seasoning and (link is None or link.status != "reviewed"):
        return _negligible(ingredient, quantity_text)
    line = _measured_line(ingredient, quantity_text, context, link)
    if seasoning and line.state == "blocked":
        return _negligible(ingredient, quantity_text)
    if line.rule == "no amount" and is_garnish_herb(ingredient.name):
        return _negligible(ingredient, quantity_text)
    return line


def _measured_line(ingredient, quantity_text, context, link):
    name = ingredient.name
    if link is None or link.status == "rejected":
        return _blocked(ingredient, quantity_text, "no match")
    if link.status == "auto" and (link.score or 0.0) < MIN_MATCH_SCORE:
        return _blocked(ingredient, quantity_text, "weak match")
    foods = [f for f in _foods(link) if f is not None]
    per_gram = _per_gram(foods) if foods else None
    if per_gram is None:
        return _blocked(ingredient, quantity_text, "no match")
    low100, high100 = _score_margin(per_gram, link)
    drained_row = _drained_row(foods[0]) if DRAINED.search(context) else None

    estimated = link.status != "reviewed" or len(foods) > 1
    rules = []
    if link.status != "reviewed":
        rules.append("unconfirmed match")

    quantity = parse_quantity(quantity_text)
    amount_rule = amount_rule_for(name, context)
    if is_spray(name) and quantity.grams is None:
        # "1 cooking spray" or "sprays of spray" is a coat, not a count.
        quantity = parse_quantity("")
        amount_rule = ASSUMED_SPRAY
    if quantity.amount is None and quantity.grams is None:
        if amount_rule is None and is_cooking_fat(name):
            amount_rule = ASSUMED_FAT
        elif amount_rule is None and is_flavouring(name):
            amount_rule = ASSUMED_FLAVOURING
        elif amount_rule is None and is_topping(name):
            amount_rule = ASSUMED_TOPPING
        if amount_rule is None or amount_rule.grams_high is None:
            return _blocked(ingredient, quantity_text, "no amount")
        grams = (float(amount_rule.grams_low or 0.0), float(amount_rule.grams_high))
        estimated = True
        rules.append(amount_rule.name)
    else:
        conversion = resolve_grams(foods[0], quantity, f"{name} {context}")
        if conversion is None:
            return _blocked(ingredient, quantity_text, "no weight")
        low = high = conversion.grams
        if drained_row is not None and "drain" not in conversion.detail.lower():
            # The line drains a with-liquid canned row: count the drained
            # solids, by USDA's drained row, at a standard drained weight.
            low100, high100 = _score_margin(_per_gram([drained_row]), link)
            low, high = low * DRAINED_SHARE * (1 - STANDARD_MARGIN), high * DRAINED_SHARE * (1 + STANDARD_MARGIN)
            estimated = True
            rules.append("drained weight")
        elif conversion.standard:
            low, high = low * (1 - STANDARD_MARGIN), high * (1 + STANDARD_MARGIN)
            estimated = True
            rules.append(f"standard weight ±{STANDARD_MARGIN:.0%}")
        elif conversion.ambiguous:
            low, high = low * (1 - AMBIGUOUS_MARGIN), high * (1 + AMBIGUOUS_MARGIN)
            estimated = True
            rules.append(f"ambiguous measure ±{AMBIGUOUS_MARGIN:.0%}")
        if quantity.low and quantity.high and quantity.amount and quantity.high > quantity.low:
            low *= quantity.low / quantity.amount
            high *= quantity.high / quantity.amount
            estimated = True
            rules.append("lost fraction" if quantity.lost_fraction else "printed range")
        elif quantity.lost_fraction and quantity.amount:
            high *= (quantity.amount + 1) / quantity.amount
            estimated = True
            rules.append("lost fraction")
        if amount_rule is not None and amount_rule.share_low is not None:
            low *= amount_rule.share_low
            high *= amount_rule.share_high
            estimated = True
            rules.append(amount_rule.name)
        grams = (low, high)

    nutrients = {
        field: _floored(grams[0] * low100[field], grams[1] * high100[field]) for field in NUTRIENT_FIELDS
    }
    # The rule a reader most needs is the one that set the amount; an
    # unconfirmed match is named on its own only when nothing else applies.
    rule = next((r for r in rules if r != "unconfirmed match"), None) or (rules[0] if rules else "measured")
    return LineRange(
        name, quantity_text, "estimated" if estimated else "calculated", rule, grams, nutrients
    )


def _score_margin(per_gram, link):
    """Widen an unconfirmed match's per-gram values by its score's shortfall."""
    low100, high100 = per_gram
    if link.status != "auto":
        return low100, high100
    margin = (1.0 - min(1.0, link.score or 0.0)) / 2
    return (
        {field: value * (1 - margin) for field, value in low100.items()},
        {field: value * (1 + margin) for field, value in high100.items()},
    )


def _floored(low, high):
    """``(low, high)`` spanning at least ±DATA_FLOOR around its midpoint."""
    mid = (low + high) / 2
    return min(low, mid * (1 - DATA_FLOOR)), max(high, mid * (1 + DATA_FLOOR))


def _drained_row(food):
    """USDA's drained row for a with-liquid canned food, or None.

    "Beans, black, mature seeds, canned" finds "Beans, black, canned, ...,
    drained and rinsed": same first two name segments, canned and drained.
    """
    name = food.name.casefold()
    if "canned" not in name or "drain" in name:
        return None
    segments = [part.strip() for part in name.split(",")]
    if len(segments) < 2:
        return None
    rows = (
        Ingredient.objects.filter(name__istartswith=segments[0], nutrition__isnull=False)
        .filter(name__icontains="canned").filter(name__icontains="drain").distinct()
    )
    matches = [
        row for row in rows
        if [part.strip() for part in row.name.casefold().split(",")][:2] == segments[:2]
        and _has_kcal(row)
    ]
    return min(matches, key=lambda row: len(row.name)) if matches else None


def _servings(servings, weight, title):
    if servings and not (servings == 1 and weight[1] > SINGLE_SERVING_MAX_G):
        return (servings, servings), False
    portion = portion_for(title)
    return (max(1.0, weight[0] / portion.high_g), max(1.0, weight[1] / portion.low_g)), True


def recipe_ranges(
    lines: Iterable[tuple[Ingredient, str, str]], servings: int | None, title: str
) -> RecipeRanges:
    """Dish and per-serving ranges for a recipe's lines, with its status."""
    results = tuple(line_range(ingredient, quantity, context) for ingredient, quantity, context in lines)
    dish = {
        field: (
            sum(r.nutrients[field][0] for r in results),
            sum(r.nutrients[field][1] for r in results),
        )
        for field in NUTRIENT_FIELDS
    }
    weight = (
        sum(r.grams[0] for r in results if r.grams),
        sum(r.grams[1] for r in results if r.grams),
    )
    states = {r.state for r in results}
    kcal_low, kcal_high = dish["kcal"]
    if not results or "blocked" in states or kcal_low <= 0 or kcal_high > MAX_SPREAD * kcal_low:
        status = "insufficient"
    elif "estimated" in states:
        status = "estimated"
    else:
        status = "calculated"
    count, estimated = _servings(servings, weight, title)
    serving = {field: (low / count[1], high / count[0]) for field, (low, high) in dish.items()}
    return RecipeRanges(status, dish, serving, count, estimated, weight, results)
