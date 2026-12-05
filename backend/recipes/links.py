"""Ingredient -> USDA food links: the matcher's proposals and a person's reviews.

The import matcher picks one food and moves on; a wrong pick ("Chicken" ->
"Chicken, meatless") silently poisons every recipe that uses it. Here the
matcher only *proposes*: it ranks a few candidates, penalising words that
change what the food is, and the link stays ``auto`` -- an estimate -- until
a person reviews it in the admin queue. Reviews are exported to
``data/reviewed_links.json`` so they survive a fresh database.
"""

import json
from collections import namedtuple
from datetime import datetime
from pathlib import Path

from django.utils import timezone

from .matching import head_noun, jaccard, significant, tokenize
from .models import Ingredient, IngredientLink, RecipeIngredient
from .nutrition import best_nutrition
from .units import parse_quantity, resolve_grams

Candidate = namedtuple("Candidate", ("ingredient", "score"))

REVIEWED_LINKS = Path(__file__).resolve().parent / "data" / "reviewed_links.json"
KEPT_STATUSES = ("reviewed", "rejected", "negligible")

# Words that change what a food is. A candidate carrying one the card lacks is
# almost always the wrong food ("meatless" chicken, "babyfood" carrots).
TRAP_WORDS = frozenset({
    "meatless", "babyfood", "imitation", "substitute", "dehydrated", "dried",
    "powder", "frozen", "flour", "infant", "formula", "restaurant",
})
TRAP_PENALTY = 0.2
HEAD_BONUS = 1.1


def _score(card_tokens, card_head, candidate, card_raw=None):
    raw = set(tokenize(candidate.name))
    tokens = set(significant(raw))
    if not tokens:
        return 0.0
    if card_tokens <= tokens:
        score = len(card_tokens) / len(tokens)
    else:
        score = jaccard(card_tokens, tokens)
    # Trap words are checked on raw tokens: "frozen" and "dried" are also
    # matching stopwords, so the significant tokens never carry them.
    if (raw & TRAP_WORDS) - (card_raw if card_raw is not None else card_tokens):
        score *= TRAP_PENALTY
    if card_head and head_noun(candidate.name) == card_head:
        score = min(1.0, score * HEAD_BONUS)
    return score


def rank_candidates(name, index, limit=5):
    """The best nutrition-bearing foods for ``name``, best first."""
    normalized = " ".join(str(name or "").split())
    if not normalized:
        return []
    ranked = {}
    certain = index.match(normalized, threshold=1.1)
    if certain is not None and certain.ingredient.pk in index.nutrition_ids:
        ranked[certain.ingredient.pk] = Candidate(certain.ingredient, 1.0)
    card_raw = set(tokenize(normalized))
    card_tokens = set(significant(card_raw))
    if card_tokens:
        head = head_noun(normalized)
        pool = index.by_head.get(head) or index.fuzzy
        for candidate in pool:
            if candidate.pk in ranked:
                continue
            score = _score(card_tokens, head, candidate, card_raw)
            if score > 0:
                ranked[candidate.pk] = Candidate(candidate, round(score, 4))
    best = sorted(ranked.values(), key=lambda c: (-c.score, len(c.ingredient.name), c.ingredient.name))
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
