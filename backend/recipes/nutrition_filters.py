"""Calorie and protein filters that respect how complete a panel is.

A computed panel that could not measure every ingredient line is a lower
bound: the missing lines can only add nutrients, never remove them. So a
lower-bound value above a maximum definitely fails, and one at or above a
minimum definitely meets it; anything else might go either way. Those
recipes stay in the results with a flag instead of being silently kept or
dropped, and recipes with no panel at all stay too, flagged unknown.

Filtered results are ordered by tier -- full panels, then lower bounds, then
no panel -- and alphabetically within each tier. The filter and the order run
in the database so pagination stays correct.
"""

from django.db.models import BooleanField, Case, F, IntegerField, Q, Value, When

TIERS = ("full", "lower_bound", "unknown")
FULL, LOWER_BOUND, UNKNOWN = range(len(TIERS))

FLAG_CODES = (
    "kcal-may-exceed",
    "kcal-may-fall-short",
    "protein-may-exceed",
    "protein-may-fall-short",
    "unknown",
)

# Filter name -> Nutrition field it bounds.
NUTRIENTS = (("kcal", "kcal"), ("protein", "protein_g"))


def _annotation(code):
    return "flag_" + code.replace("-", "_")


def nutrition_tier(recipe):
    """The tier name for ``recipe``, by the same rule as ``tier_rank``."""
    nutrition = getattr(recipe, "nutrition", None)
    if nutrition is None:
        return TIERS[UNKNOWN]
    if nutrition.method != "source" and nutrition.lines_used < nutrition.lines_total:
        return TIERS[LOWER_BOUND]
    return TIERS[FULL]


def nutrition_flags(recipe):
    """Flag codes set on ``recipe`` by ``apply_nutrition_filters``, in order."""
    return [code for code in FLAG_CODES if getattr(recipe, _annotation(code), False)]


def _flag(condition):
    return Case(
        When(condition, then=Value(True)),
        default=Value(False),
        output_field=BooleanField(),
    )


def apply_nutrition_filters(
    recipes, *, kcal_min=None, kcal_max=None, protein_min=None, protein_max=None
):
    """Filter ``recipes`` by nutrient limits, flag uncertain matches, and order.

    With no limit set the queryset is only ordered by name.
    """
    limits = {
        "kcal": (kcal_min, kcal_max),
        "protein": (protein_min, protein_max),
    }
    if all(value is None for pair in limits.values() for value in pair):
        return recipes.order_by("name")

    recipes = recipes.annotate(
        tier_rank=Case(
            When(nutrition__isnull=True, then=Value(UNKNOWN)),
            When(nutrition__method="source", then=Value(FULL)),
            When(
                nutrition__lines_used__lt=F("nutrition__lines_total"),
                then=Value(LOWER_BOUND),
            ),
            default=Value(FULL),
            output_field=IntegerField(),
        )
    )
    no_panel = Q(nutrition__isnull=True)
    lower_bound = Q(tier_rank=LOWER_BOUND)
    flags = {_annotation("unknown"): _flag(no_panel)}

    for name, field in NUTRIENTS:
        minimum, maximum = limits[name]
        value = f"nutrition__{field}"
        if maximum is not None:
            # A floor above the maximum definitely fails; at or below it, the
            # true value may still be higher.
            recipes = recipes.filter(no_panel | Q(**{f"{value}__lte": maximum}))
            flags[_annotation(f"{name}-may-exceed")] = _flag(lower_bound)
        if minimum is not None:
            # A floor below the minimum may still reach it once the missing
            # lines are counted.
            recipes = recipes.filter(
                no_panel | lower_bound | Q(**{f"{value}__gte": minimum})
            )
            flags[_annotation(f"{name}-may-fall-short")] = _flag(
                lower_bound & Q(**{f"{value}__lt": minimum})
            )

    return recipes.annotate(**flags).order_by("tier_rank", "name")
