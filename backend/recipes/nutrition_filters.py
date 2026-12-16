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

A computed panel for a recipe with no serving count holds the whole recipe,
so its per-serving value is unknown: a whole cake is not one serving. Those
recipes stay in filtered results, flagged ``per-serving-unknown`` and ordered
after the lower bounds, instead of being judged as if the batch were one
portion. A printed (``source``) panel is already per serving and is judged
normally.

Two other bases judge every panel, serving count or not:

- ``basis="whole"`` scales each panel to the whole dish. Lower bounds keep
  their meaning: missing lines can only add to a total.
- ``basis="per100g"`` divides the whole dish by the weight of its measured
  lines. That is a density, not a total, so a partial panel is no bound on
  it either way: it is judged as it stands.
"""

from django.db.models import (
    BooleanField,
    Case,
    ExpressionWrapper,
    F,
    FloatField,
    IntegerField,
    Q,
    Value,
    When,
)
from django.db.models.functions import Coalesce, NullIf, Replace

# Names sort as read: a kept pun quote ("Grate" Apple Crisp) files under G,
# not ahead of every name.
NAME_ORDER = Replace("name", Value('"'), Value(""))

TIERS = ("full", "lower_bound", "unknown")
FULL, LOWER_BOUND, UNKNOWN = range(len(TIERS))

FLAG_CODES = (
    "kcal-may-exceed",
    "kcal-may-fall-short",
    "protein-may-exceed",
    "protein-may-fall-short",
    "per-serving-unknown",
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
    recipes,
    *,
    kcal_min=None,
    kcal_max=None,
    protein_min=None,
    protein_max=None,
    basis="serving",
):
    """Filter ``recipes`` by nutrient limits, flag uncertain matches, and order.

    ``basis`` is ``"serving"``, ``"whole"`` or ``"per100g"``; see the module.
    With no limit set the queryset is only ordered by name.
    """
    limits = {
        "kcal": (kcal_min, kcal_max),
        "protein": (protein_min, protein_max),
    }
    if all(value is None for pair in limits.values() for value in pair):
        return recipes.order_by(NAME_ORDER, "name")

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
    flags = {_annotation("unknown"): _flag(no_panel)}
    if basis not in ("serving", "whole", "per100g"):
        raise ValueError(f"unknown basis {basis!r}")
    if basis != "serving":
        # A panel holds one serving when the recipe has a serving count.
        portions = Coalesce(NullIf(F("servings"), Value(0)), Value(1))
        scale = portions
        if basis == "per100g":
            scale = portions * Value(100.0) / NullIf(F("nutrition__weight_g"), Value(0.0))
            # No weight, no density: such a panel can't be judged per 100 g.
            no_panel = no_panel | Q(nutrition__weight_g__lte=0)
            flags = {_annotation("unknown"): _flag(no_panel)}
        recipes = recipes.annotate(
            **{
                f"basis_{name}": ExpressionWrapper(
                    F(f"nutrition__{field}") * scale, output_field=FloatField()
                )
                for name, field in NUTRIENTS
            }
        )
        no_servings = None
        unjudged = no_panel
        lower_bound = Q(tier_rank=LOWER_BOUND) if basis == "whole" else Q(pk__in=[])
    else:
        no_servings = (
            (Q(servings__isnull=True) | Q(servings=0))
            & Q(nutrition__isnull=False)
            & ~Q(nutrition__method="source")
        )
        unjudged = no_panel | no_servings
        lower_bound = Q(tier_rank=LOWER_BOUND) & ~no_servings
        flags[_annotation("per-serving-unknown")] = _flag(no_servings)

    for name, field in NUTRIENTS:
        minimum, maximum = limits[name]
        value = f"basis_{name}" if basis != "serving" else f"nutrition__{field}"
        if maximum is not None:
            # A floor above the maximum definitely fails; at or below it, the
            # true value may still be higher.
            recipes = recipes.filter(unjudged | Q(**{f"{value}__lte": maximum}))
            flags[_annotation(f"{name}-may-exceed")] = _flag(lower_bound)
        if minimum is not None:
            # A floor below the minimum may still reach it once the missing
            # lines are counted.
            recipes = recipes.filter(
                unjudged | lower_bound | Q(**{f"{value}__gte": minimum})
            )
            flags[_annotation(f"{name}-may-fall-short")] = _flag(
                lower_bound & Q(**{f"{value}__lt": minimum})
            )

    order_rank = Case(
        When(no_panel, then=Value(3)),
        *([When(no_servings, then=Value(2))] if no_servings is not None else []),
        When(lower_bound, then=Value(1)),
        default=Value(0),
        output_field=IntegerField(),
    )
    return recipes.annotate(**flags, order_rank=order_rank).order_by(
        "order_rank", NAME_ORDER, "name"
    )
