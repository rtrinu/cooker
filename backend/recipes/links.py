"""Ingredient -> USDA food links: the matcher's proposals and a person's reviews.

The import matcher picks one food and moves on; a wrong pick ("Chicken" ->
"Chicken, meatless") silently poisons every recipe that uses it. Here the
matcher only *proposes*: it ranks a few candidates, penalising words that
change what the food is, and the link stays ``auto`` -- an estimate -- until
a person reviews it in the admin queue. Reviews are exported to
``data/reviewed_links.json`` so they survive a fresh database.
"""

import json
import re
from collections import namedtuple
from datetime import datetime
from pathlib import Path

from django.utils import timezone

from .matching import COOKING_WORDS, STATE_WORDS, card_terms, food_terms, significant, tokenize
from .models import Ingredient, IngredientLink, RecipeIngredient
from .nutrition import best_nutrition
from .units import parse_quantity, resolve_grams

Candidate = namedtuple("Candidate", ("ingredient", "score"))

REVIEWED_LINKS = Path(__file__).resolve().parent / "data" / "reviewed_links.json"
KEPT_STATUSES = ("reviewed", "rejected", "negligible")

# Words that change what a food is. A candidate carrying one the card lacks is
# almost always the wrong food ("meatless" chicken, "fat free" topping).
TRAP_WORDS = frozenset({
    "meatless", "babyfood", "imitation", "substitute", "dehydrated", "dried",
    "powder", "frozen", "flour", "infant", "formula", "restaurant", "free",
    "topping",
})
TRAP_PENALTY = 0.2
COOKING_PENALTY = 0.6
BRANDED_PENALTY = 0.3
# Per state word ("canned", "dried", "frozen", "cooked") one side has and the
# other lacks: canned beans are not dry beans.
STATE_PENALTY = 0.8
# A "Spices, ..." row for a card that names no spice form ("red bell pepper"
# is not cayenne) unless the row matches every word the card gives.
SPICE_PENALTY = 0.7
SPICE_CARD_WORDS = frozenset({"spice", "ground", "powder", "dried", "seed", "seeds"})
NOT_LEAD_PENALTY = 0.9
EXTRA_WORD_PENALTY = 0.97
# A candidate without the card's food word can only be a related food.
RELATED_BASE = 0.4
# A bare everyday name means the everyday food. USDA lists many namesakes
# ("Egg, yolk", "Milk, sheep", "Carob flour", "Water convolvulus") that the
# scorer cannot tell apart from the plain food, so these few are fixed by
# hand. Keys are the card's significant tokens; a qualified card ("brown
# sugar", "egg yolk") has other tokens and still goes through the scorer.
DEFAULT_FOODS = {
    ("egg",): "Egg, whole, raw, fresh",
    ("sugar",): "Sugars, granulated",
    ("milk",): "Milk, whole, 3.25% milkfat, with added vitamin D",
    ("olive", "oil"): "Oil, olive, salad or cooking",
    ("extra", "virgin", "olive", "oil"): "Oil, olive, salad or cooking",
    ("flour",): "Wheat flour, white, all-purpose, enriched, bleached",
    ("all", "purpose", "flour"): "Wheat flour, white, all-purpose, enriched, bleached",
    ("water",): "Beverages, water, tap, drinking",
    ("lemon",): "Lemons, raw, without peel",
}


def _score(card, candidate, terms=None):
    """How well a USDA food fits a card: 1.0 is the food exactly, plainly.

    The card's food word must be in the candidate. Matching its modifier words
    raises the score from 0.85 to 1.0, a state word only one side has lowers
    it, and each extra word the candidate
    carries ("bulb", "packed") lowers it a little, so the plainest row of the
    right food wins. Trap words, cooking the card didn't ask for, branded
    products and a food that is not the candidate's lead are penalised.
    """
    terms = terms or food_terms(candidate.name)
    if not terms.tokens or not card.food:
        return 0.0
    mods = card.mods - STATE_WORDS
    if card.food in terms.tokens:
        score = 1.0
    elif card.mods & terms.tokens:
        score = RELATED_BASE
    else:
        return 0.0
    coverage = len(mods & terms.tokens) / len(mods) if mods else 1.0
    score *= 0.85 + 0.15 * coverage
    score *= EXTRA_WORD_PENALTY ** len(terms.tokens - card.mods - {card.food} - STATE_WORDS)
    score *= STATE_PENALTY ** len((card.raw & STATE_WORDS) ^ (terms.raw & STATE_WORDS))
    if card.food not in terms.lead:
        score *= NOT_LEAD_PENALTY
    if (terms.raw & TRAP_WORDS) - card.raw:
        score *= TRAP_PENALTY
    if (terms.raw & COOKING_WORDS) - card.raw:
        score *= COOKING_PENALTY
    if terms.branded:
        score *= BRANDED_PENALTY
    if terms.spice and coverage < 1.0 and not (card.raw & SPICE_CARD_WORDS):
        score *= SPICE_PENALTY
    return score


def default_food_name(name):
    """The USDA name a bare everyday card means, or None."""
    return DEFAULT_FOODS.get(tuple(significant(tokenize(str(name or "")))))


# Below this a match is not used (see nutrition_ranges.MIN_MATCH_SCORE), so a
# name scoring under it is worth retrying as its alternatives and spellings.
RETRY_BELOW = 0.3
ALTERNATIVE_SPLIT = re.compile(r"\s+or\s+|\s*/\s*", re.I)


def rank_candidates(name, index, limit=5):
    """The best nutrition-bearing foods for ``name``, best first.

    Ties go to a food with household measures, then the shorter name. A name
    with no usable match is retried as each of its alternatives ("rotini or
    macaroni"), and the best of those is used.
    """
    best = _rank(name, index, limit)
    if best and best[0].score >= RETRY_BELOW:
        return best
    for variant in name_variants(name, index):
        ranked = _rank(variant, index, limit)
        if ranked and (not best or ranked[0].score > best[0].score):
            best = ranked
    return best


def name_variants(name, index):
    """Alternative readings of a card name: each "or" option after the first.

    Misspelt words are not corrected: a close spelling is often a different
    food ("sherry" -> "cherry", "pancetta" -> "pancreas").
    """
    text = re.sub(r"\([^)]*\)", " ", str(name or ""))
    parts = [p.strip() for p in ALTERNATIVE_SPLIT.split(text) if p.strip()]
    return parts[1:] if len(parts) > 1 else []


def _rank(name, index, limit):
    normalized = " ".join(str(name or "").split())
    if not normalized:
        return []
    ranked = {}
    certain = index.match(normalized, threshold=1.1)
    if certain is not None and certain.ingredient.pk in index.nutrition_ids:
        ranked[certain.ingredient.pk] = Candidate(certain.ingredient, 1.0)
    default = index.by_name.get(default_food_name(normalized))
    if default is not None and default.pk in index.nutrition_ids:
        ranked[default.pk] = Candidate(default, 1.0)
    card = card_terms(normalized)
    pool = {}
    for token in {card.food, *card.mods} - {""}:
        for candidate in index.by_token.get(token, ()):
            pool[candidate.pk] = candidate
    for candidate in pool.values():
        if candidate.pk in ranked:
            continue
        score = _score(card, candidate, index.terms.get(candidate.pk))
        if score > 0:
            ranked[candidate.pk] = Candidate(candidate, round(score, 4))
    has_measures = index.measure_ids
    best = sorted(ranked.values(), key=lambda c: (
        -c.score, c.ingredient is not default, c.ingredient.pk not in has_measures,
        len(c.ingredient.name), c.ingredient.name,
    ))
    return best[:limit]


def kcal_impact_for(ingredient, target):
    """Estimated kcal of ``target`` across every line that uses ``ingredient``."""
    if target is None:
        return 0.0
    nutrition = best_nutrition(target)
    if nutrition is None or not nutrition.kcal:
        return 0.0
    total = 0.0
    for line in RecipeIngredient.objects.filter(ingredient=ingredient):
        quantity = parse_quantity(line.quantity_text)
        if quantity.amount is None and quantity.grams is None:
            continue
        conversion = resolve_grams(target, quantity, f"{target.name} {line.raw_text}")
        if conversion is not None:
            total += nutrition.kcal * conversion.grams / nutrition.serving_size_g
    return round(total, 2)


def _candidate_rows(candidates):
    return [{"id": c.ingredient.pk, "name": c.ingredient.name, "score": c.score} for c in candidates]


def link_ingredient(ingredient, index):
    """Create or refresh the matcher's link for ``ingredient``.

    A link a person decided on keeps its target and status; only its
    candidate list and calorie impact are refreshed.
    """
    candidates = rank_candidates(ingredient.name, index)
    if ingredient.nutrition.exists():
        others = [c for c in candidates if c.ingredient.pk != ingredient.pk]
        candidates = [Candidate(ingredient, 1.0), *others][:5]
    link, _ = IngredientLink.objects.get_or_create(source=ingredient)
    if link.status == "auto":
        top = candidates[0] if candidates else None
        link.target = top.ingredient if top else None
        link.score = top.score if top else 0.0
    link.candidates = _candidate_rows(candidates)
    impact_target = link.target or (candidates[0].ingredient if candidates else None)
    link.kcal_impact = kcal_impact_for(ingredient, impact_target)
    link.save()
    return link


def export_reviewed(path=REVIEWED_LINKS):
    """Write every link a person decided on to ``path``; returns the count."""
    rows = []
    links = IngredientLink.objects.filter(status__in=KEPT_STATUSES).select_related("source", "target")
    for link in links.order_by("source__name"):
        rows.append({
            "source": link.source.name,
            "target": link.target.name if link.target else None,
            "status": link.status,
            "reviewed_by": link.reviewed_by,
            "reviewed_at": link.reviewed_at.isoformat() if link.reviewed_at else None,
        })
    Path(path).write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n")
    return len(rows)


def import_reviewed(path=REVIEWED_LINKS):
    """Apply reviewed links from ``path``; returns ``(applied, warnings)``.

    Rows naming an ingredient this database doesn't have are skipped with a
    warning rather than guessed at.
    """
    path = Path(path)
    if not path.exists():
        return 0, []
    applied, warnings = 0, []
    for row in json.loads(path.read_text() or "[]"):
        source = Ingredient.objects.filter(name=row.get("source")).first()
        if source is None:
            warnings.append(f"no ingredient named {row.get('source')!r}")
            continue
        target = None
        if row.get("target"):
            target = Ingredient.objects.filter(name=row["target"]).first()
            if target is None:
                warnings.append(f"{source.name!r}: no target named {row['target']!r}")
                continue
        status = row.get("status")
        if status not in KEPT_STATUSES:
            warnings.append(f"{source.name!r}: unknown status {status!r}")
            continue
        reviewed_at = row.get("reviewed_at")
        stamp = datetime.fromisoformat(reviewed_at) if reviewed_at else None
        current = IngredientLink.objects.filter(source=source).first()
        # The database is the source of truth: a decision made there since the
        # file was written stands.
        if current is not None and current.status != "auto" and (
            stamp is None or (current.reviewed_at and current.reviewed_at >= stamp)
        ):
            continue
        IngredientLink.objects.update_or_create(
            source=source,
            defaults={
                "target": target,
                "status": status,
                "score": 1.0 if target else 0.0,
                "reviewed_by": row.get("reviewed_by") or "",
                "reviewed_at": stamp or timezone.now(),
            },
        )
        applied += 1
    return applied, warnings
