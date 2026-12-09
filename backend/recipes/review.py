"""Numbers the review queue and the launch check report."""

from django.db.models import Sum

from .models import IngredientLink

DONE_STATUSES = ("reviewed", "negligible")


def review_progress():
    """How much of the estimated calories rest on links a person decided."""
    links = IngredientLink.objects.all()
    total_impact = links.aggregate(total=Sum("kcal_impact"))["total"] or 0.0
    done = links.filter(status__in=DONE_STATUSES)
    done_impact = done.aggregate(total=Sum("kcal_impact"))["total"] or 0.0
    return {
        "reviewed": done.count(),
        "total": links.count(),
        "kcal_share": done_impact / total_impact if total_impact else 0.0,
    }


# The launch gate from the design: all three must pass before
# NUTRITION_RANGES_LIVE is switched on.
MIN_COVERAGE = 0.80
MIN_INSIDE = 0.80
# Raised from 0.25 on 2026-12-09: the ±10% data floor alone makes every
# range 20% wide.
MAX_MEDIAN_WIDTH = 0.35


def _reference_ranges(reference):
    from .nutrition_ranges import recipe_ranges

    recipe = reference.recipe
    rows = recipe.ingredients.select_related("ingredient")
    return recipe_ranges(
        [(row.ingredient, row.quantity_text, row.raw_text or row.ingredient.name) for row in rows],
        recipe.servings,
        recipe.name,
    )


def range_accuracy(references, report=None):
    """How often a source's printed kcal falls inside our per-serving range.

    ``report``, when given, is called with ``(reference, ranges, inside)``
    for each recipe. Insufficient recipes count as checked and not inside.
    """
    import statistics

    checked = inside = 0
    widths = []
    for reference in references.select_related("recipe"):
        ranges = _reference_ranges(reference)
        checked += 1
        hit = False
        if ranges.status != "insufficient":
            low, high = ranges.serving["kcal"]
            hit = low - 0.5 <= reference.kcal <= high + 0.5
            widths.append((high - low) / ((high + low) / 2) if high + low else 0.0)
        inside += hit
        if report is not None:
            report(reference, ranges, hit)
    return {
        "checked": checked,
        "inside": inside,
        "inside_share": inside / checked if checked else 0.0,
        "median_width": statistics.median(widths) if widths else 0.0,
    }
