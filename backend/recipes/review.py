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
