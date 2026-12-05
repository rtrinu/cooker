from django.contrib import admin, messages
from django.utils import timezone
from django.utils.html import format_html_join

from .models import (
    Ingredient,
    IngredientLink,
    IngredientMeasure,
    IngredientNutrition,
    Nutrition,
    NutritionReference,
    Recipe,
    RecipeIngredient,
    Substitution,
)
from .nutrition import best_nutrition
from .range_store import recompute_for_ingredients
from .review import review_progress


class IngredientMeasureInline(admin.TabularInline):
    model = IngredientMeasure
    extra = 0
    fields = (
        "measure",
        "source_label",
        "amount",
        "gram_weight",
        "sequence",
        "measurement_system",
        "preparation_state",
        "conversion_source",
        "confidence",
    )


@admin.register(Ingredient)
class IngredientAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "processing_status", "processed_at")
    list_filter = ("category", "processing_status")
    search_fields = ("name",)
    inlines = [IngredientMeasureInline]


@admin.register(IngredientMeasure)
class IngredientMeasureAdmin(admin.ModelAdmin):
    list_display = (
        "ingredient",
        "measure",
        "amount",
        "gram_weight",
        "measurement_system",
        "conversion_source",
        "confidence",
        "sequence",
    )
    list_filter = ("measurement_system", "conversion_source")
    search_fields = ("ingredient__name", "source_label")


@admin.register(IngredientNutrition)
class IngredientNutritionAdmin(admin.ModelAdmin):
    list_display = (
        "ingredient",
        "serving_size_g",
        "kcal",
        "protein_g",
        "carbs_g",
        "fat_g",
        "fiber_g",
        "saturated_fat_g",
        "sugar_g",
        "sodium_mg",
        "verification_status",
        "confidence",
        "source",
        "source_id",
    )
    list_filter = ("source", "verification_status")
    search_fields = ("ingredient__name", "source_id")


class RecipeIngredientInline(admin.TabularInline):
    model = RecipeIngredient
    extra = 1
    autocomplete_fields = ("ingredient",)
    fields = (
        "ingredient",
        "quantity_text",
        "raw_text",
        "position",
        "grams",
        "grams_method",
        "grams_detail",
        "grams_confidence",
    )
    readonly_fields = ("grams", "grams_method", "grams_detail", "grams_confidence")


class NutritionInline(admin.TabularInline):
    model = Nutrition
    max_num = 1
    extra = 1
    fields = (
        "kcal",
        "protein_g",
        "carbs_g",
        "fat_g",
        "fiber_g",
        "method",
        "weight_g",
        "confidence",
        "warnings",
    )


class NutritionReferenceInline(admin.StackedInline):
    model = NutritionReference
    max_num = 1
    extra = 0
    fields = ("kcal", "protein_g", "carbs_g", "fat_g", "fiber_g")


@admin.register(Substitution)
class SubstitutionAdmin(admin.ModelAdmin):
    list_display = ("from_ingredient", "to_ingredient", "swap_note")
    search_fields = ("from_ingredient__name", "to_ingredient__name")
    autocomplete_fields = ("from_ingredient", "to_ingredient")


@admin.register(Recipe)
class RecipeAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "servings",
        "source",
        "collection",
        "total_time",
        "kcal",
        "protein_g",
        "tag_list",
    )
    list_filter = ("category", "source", "collection")
    search_fields = ("name", "slug", "source_id", "collection")
    inlines = [RecipeIngredientInline, NutritionInline, NutritionReferenceInline]

    @admin.display(description="total time")
    def total_time(self, obj):
        if obj.prep_mins is None or obj.cook_mins is None:
            return "\u2014"
        return f"{obj.prep_mins + obj.cook_mins} min"

    @admin.display(description="kcal")
    def kcal(self, obj):
        n = getattr(obj, "nutrition", None)
        return n.kcal if n else "\u2014"

    @admin.display(description="protein g")
    def protein_g(self, obj):
        n = getattr(obj, "nutrition", None)
        return n.protein_g if n else "\u2014"

    @admin.display(description="tags")
    def tag_list(self, obj):
        return ", ".join(obj.tags)


class ConfirmExistingFilter(admin.SimpleListFilter):
    """Auto links whose lines already sit on a USDA row: quick to confirm."""

    title = "existing links"
    parameter_name = "existing"

    def lookups(self, request, model_admin):
        return (("confirm", "Confirm existing links"),)

    def queryset(self, request, queryset):
        if self.value() == "confirm":
            return queryset.filter(status="auto", source__nutrition__isnull=False).distinct()
        return queryset


@admin.register(IngredientLink)
class IngredientLinkAdmin(admin.ModelAdmin):
    """The review queue: biggest calorie impact first."""

    list_display = ("source", "examples", "target", "status", "score", "impact", "candidate_list")
    list_filter = ("status", ConfirmExistingFilter)
    search_fields = ("source__name",)
    ordering = ("-kcal_impact",)
    autocomplete_fields = ("target",)
    readonly_fields = ("source", "candidate_list", "examples", "reviewed_by", "reviewed_at")
    fields = ("source", "examples", "candidate_list", "target", "status", "reviewed_by", "reviewed_at")
    actions = ("accept_top", "mark_negligible", "mark_rejected")
    list_select_related = ("source", "target")

    @admin.display(description="kcal impact", ordering="kcal_impact")
    def impact(self, link):
        return round(link.kcal_impact)

    @admin.display(description="recipe lines")
    def examples(self, link):
        rows = RecipeIngredient.objects.filter(ingredient=link.source).values_list("raw_text", flat=True)[:2]
        return " | ".join(text for text in rows if text)

    @admin.display(description="candidates (kcal / protein per 100 g)")
    def candidate_list(self, link):
        found = Ingredient.objects.in_bulk([row["id"] for row in link.candidates or []])
        items = []
        for row in link.candidates or []:
            food = found.get(row["id"])
            record = best_nutrition(food) if food else None
            if record is None:
                continue
            per100 = 100 / record.serving_size_g
            items.append((
                row["name"],
                round((record.kcal or 0) * per100),
                round((record.protein_g or 0) * per100, 1),
                row["score"],
            ))
        return format_html_join("", "<div>{} — {} kcal, {} g protein (score {})</div>", items)

    def _decide(self, request, links, status, top=False):
        now = timezone.now()
        user = request.user.get_username()
        for link in links:
            if top and link.candidates:
                link.target_id = link.candidates[0]["id"]
            link.status = status
            link.reviewed_by = user
            link.reviewed_at = now
            link.save()
        recompute_for_ingredients([link.source_id for link in links])

    @admin.action(description="Accept the top candidate")
    def accept_top(self, request, queryset):
        links = list(queryset)
        self._decide(request, links, "reviewed", top=True)
        self.message_user(request, f"Accepted {len(links)} links.", messages.SUCCESS)

    @admin.action(description="Mark negligible (adds no meaningful nutrition)")
    def mark_negligible(self, request, queryset):
        self._decide(request, list(queryset), "negligible")

    @admin.action(description="Reject (no USDA food fits)")
    def mark_rejected(self, request, queryset):
        self._decide(request, list(queryset), "rejected")

    def save_model(self, request, obj, form, change):
        # Picking a food by hand is a review, even if the status was left alone.
        if obj.status == "auto" and "target" in getattr(form, "changed_data", ()):
            obj.status = "reviewed"
        obj.reviewed_by = request.user.get_username()
        obj.reviewed_at = timezone.now()
        super().save_model(request, obj, form, change)
        recompute_for_ingredients([obj.source_id])

    def changelist_view(self, request, extra_context=None):
        progress = review_progress()
        progress["kcal_percent"] = round(progress["kcal_share"] * 100)
        return super().changelist_view(request, {**(extra_context or {}), "review_progress": progress})
