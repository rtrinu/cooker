from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

# The five nutrients recipe totals have always used. Keeping aggregation on
# this tuple means adding a stored nutrient cannot silently change an existing
# calorie or macro figure.
NUTRIENT_FIELDS = ("kcal", "protein_g", "carbs_g", "fat_g", "fiber_g")
# Nutrients stored per ingredient but not yet rolled into recipe panels.
EXTENDED_NUTRIENT_FIELDS = ("saturated_fat_g", "sugar_g", "sodium_mg")
INGREDIENT_NUTRIENT_FIELDS = NUTRIENT_FIELDS + EXTENDED_NUTRIENT_FIELDS

VERIFICATION_STATUSES = (
    ("unverified", "unverified"),
    ("estimated", "estimated"),
    ("verified", "verified"),
)

PROCESSING_STATUSES = (
    ("pending", "pending"),
    ("processing", "processing"),
    ("matched", "matched"),
    ("needs_review", "needs review"),
    ("unavailable", "unavailable"),
    ("failed", "failed"),
)

MEASUREMENT_SYSTEMS = (
    ("us", "US customary"),
    ("metric", "metric"),
    ("imperial", "imperial"),
    ("unspecified", "unspecified"),
)


def nonnegative_or_null(field):
    """Constraint helper: a value is fine as long as it is not negative."""
    return models.Q(**{f"{field}__isnull": True}) | models.Q(**{f"{field}__gte": 0})


def confidence_or_null(field):
    """Constraint helper: confidence, when present, is a 0..1 score."""
    return models.Q(**{f"{field}__isnull": True}) | (
        models.Q(**{f"{field}__gte": 0}) & models.Q(**{f"{field}__lte": 1})
    )


class Ingredient(models.Model):
    name = models.CharField(max_length=255, unique=True)
    aliases = models.JSONField(default=list, blank=True)
    category = models.CharField(max_length=50, blank=True)
    # State of the automated nutrition lookup for this ingredient. A row with
    # an explicit nutrition record is ``matched``; a failure stays visible
    # rather than looking like an ingredient with no data.
    processing_status = models.CharField(
        max_length=20, choices=PROCESSING_STATUSES, default="pending", db_index=True
    )
    processing_error = models.TextField(blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.name


class IngredientNutrition(models.Model):
    ingredient = models.ForeignKey(
        Ingredient, on_delete=models.CASCADE, related_name="nutrition"
    )
    kcal = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    protein_g = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    carbs_g = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    fat_g = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    fiber_g = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    saturated_fat_g = models.FloatField(
        null=True, blank=True, validators=[MinValueValidator(0)]
    )
    sugar_g = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    sodium_mg = models.FloatField(null=True, blank=True, validators=[MinValueValidator(0)])
    serving_size_g = models.FloatField(validators=[MinValueValidator(0)])
    source = models.CharField(max_length=200)
    source_id = models.CharField(max_length=200)
    publication_date = models.DateField(null=True, blank=True)
    # How sure the automated matcher is that this record describes the
    # ingredient, kept separate from measurement-conversion confidence.
    confidence = models.FloatField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )
    verification_status = models.CharField(
        max_length=20, choices=VERIFICATION_STATUSES, default="unverified"
    )
    retrieved_at = models.DateTimeField(null=True, blank=True)
    # Licence terms travel with the record so a commercial deployment can
    # show attribution and know which obligations apply to each source.
    license = models.CharField(max_length=100, blank=True)
    attribution = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("ingredient", "source", "source_id"),
                name="unique_ingredient_nutrition_source",
            ),
            models.CheckConstraint(
                condition=models.Q(serving_size_g__gt=0)
                & nonnegative_or_null("kcal")
                & nonnegative_or_null("protein_g")
                & nonnegative_or_null("carbs_g")
                & nonnegative_or_null("fat_g")
                & nonnegative_or_null("fiber_g")
                & nonnegative_or_null("saturated_fat_g")
                & nonnegative_or_null("sugar_g")
                & nonnegative_or_null("sodium_mg")
                & (confidence_or_null("confidence")),
                name="ingredient_nutrition_valid_values",
            ),
        ]


class IngredientMeasure(models.Model):
    """One household measure of an ingredient, from the USDA foodPortions table.

    ``amount`` of ``measure`` weighs ``gram_weight`` grams, so a recipe asking
    for 2 cups converts with ``2 * gram_weight / amount``. Derived from the
    dataset and replaced wholesale on re-import.
    """

    ingredient = models.ForeignKey(
        Ingredient, on_delete=models.CASCADE, related_name="measures"
    )
    measure = models.CharField(max_length=50)
    source_label = models.CharField(max_length=100, blank=True)
    amount = models.FloatField()
    gram_weight = models.FloatField()
    sequence = models.PositiveIntegerField(default=1)
    measurement_system = models.CharField(
        max_length=20, choices=MEASUREMENT_SYSTEMS, default="unspecified"
    )
    preparation_state = models.CharField(max_length=50, blank=True)
    conversion_source = models.CharField(max_length=100, blank=True)
    # Confidence in this gram conversion, separate from nutrition confidence.
    confidence = models.FloatField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )

    class Meta:
        ordering = ("ingredient", "sequence")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gt=0)
                & models.Q(gram_weight__gt=0)
                & (confidence_or_null("confidence")),
                name="ingredient_measure_valid_values",
            ),
        ]

    def __str__(self):
        label = self.source_label or self.measure
        return f"{self.amount:g} {label} = {self.gram_weight:g} g"


class Recipe(models.Model):
    slug = models.CharField(max_length=200, unique=True, null=True, blank=True)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    servings = models.PositiveIntegerField(default=1, null=True, blank=True)
    serving_size = models.CharField(max_length=100, blank=True)
    prep_mins = models.PositiveIntegerField(null=True, blank=True)
    cook_mins = models.PositiveIntegerField(null=True, blank=True)
    # Estimated from the method by ``recipes.timing`` (or the source's own
    # prep and cook times, where it gave them): the whole time from start to
    # table, and how much of it is waiting (chilling, rising, marinating).
    total_mins = models.PositiveIntegerField(null=True, blank=True, db_index=True)
    wait_mins = models.PositiveIntegerField(null=True, blank=True)
    tags = models.JSONField(default=list, blank=True)
    category = models.CharField(max_length=50, blank=True)
    cuisine = models.CharField(max_length=50, blank=True, db_index=True)
    contributor = models.CharField(max_length=100, blank=True)
    source_url = models.URLField(blank=True)
    directions = models.TextField(blank=True)

    # Provenance for imported corpora. ``source`` and ``source_id`` identify a
    # recipe in the source system, so re-imports update instead of duplicating.
    # Both stay blank for recipes that were entered by hand or came from a PDF.
    source = models.CharField(max_length=50, blank=True, db_index=True)
    source_id = models.CharField(max_length=200, blank=True)
    source_title = models.CharField(max_length=300, blank=True)
    source_year = models.CharField(max_length=20, blank=True)
    license = models.CharField(max_length=50, blank=True)
    attribution = models.TextField(blank=True)
    collection = models.CharField(max_length=100, blank=True)

    # A picture to show with the recipe, set by ``assign_photos`` (see
    # ``recipes.dish_photos``). "recipe" is a photo of this very recipe (the
    # USDA cards); "example" is a freely licensed photo of the kind of dish,
    # so a cook can guess what to expect. Credit and licence go with it.
    photo_url = models.URLField(max_length=500, blank=True)
    photo_kind = models.CharField(max_length=10, blank=True)
    photo_subject = models.CharField(max_length=200, blank=True)
    photo_credit = models.CharField(max_length=300, blank=True)
    photo_license = models.CharField(max_length=100, blank=True)
    photo_page_url = models.URLField(max_length=500, blank=True)

    # Dietary tags estimated from the ingredient lines by ``recipes.diet``.
    # Each one is a claim that no blocking ingredient was found, never a
    # certification; ``diet_contains`` names pork, alcohol or shellfish when
    # a line clearly includes them. Kept current by the importers and by the
    # ``compute_diet`` command.
    is_vegetarian = models.BooleanField(default=False, db_index=True)
    is_vegan = models.BooleanField(default=False, db_index=True)
    # No meat other than fish and seafood (vegetarian dishes included).
    is_pescatarian = models.BooleanField(default=False, db_index=True)
    is_dairy_free = models.BooleanField(default=False, db_index=True)
    is_gluten_free = models.BooleanField(default=False, db_index=True)
    is_nut_free = models.BooleanField(default=False, db_index=True)
    # Halal-friendly: no pork, lard, alcohol or gelatin. A recipe with meat
    # still needs halal meat.
    is_halal = models.BooleanField(default=False, db_index=True)
    diet_contains = models.JSONField(default=list, blank=True)
    # The 14 major allergens the ingredient lines name, estimated by
    # ``recipes.allergens`` alongside the diet tags. Stored as ",eggs,milk,"
    # so a "free from" filter is a substring test; ``allergens`` unpacks it.
    allergen_codes = models.CharField(max_length=200, blank=True, default="")

    # Foods the directions use but no ingredient line names, found by
    # ``recipes.completeness`` whenever the dietary tags are estimated. A
    # recipe with enough of them is marked incomplete: it claims no dietary
    # tag and the finder lists it last.
    missing_ingredients = models.JSONField(default=list, blank=True)
    ingredients_incomplete = models.BooleanField(default=False, db_index=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("source", "source_id"),
                condition=~models.Q(source="") & ~models.Q(source_id=""),
                name="unique_recipe_source_id",
            ),
        ]

    def __str__(self):
        return self.name

    @property
    def allergens(self):
        from .allergens import unpack

        return unpack(self.allergen_codes)

    @property
    def diet(self):
        """The estimated dietary tags, in display order."""
        return [tag for tag, field in DIET_FIELDS.items() if getattr(self, field)]


# Dietary tag (as shown and as accepted by the API) to its Recipe field.
DIET_FIELDS = {
    "vegetarian": "is_vegetarian",
    "vegan": "is_vegan",
    "pescatarian": "is_pescatarian",
    "dairy-free": "is_dairy_free",
    "gluten-free": "is_gluten_free",
    "nut-free": "is_nut_free",
    "halal": "is_halal",
}


class RecipeIngredient(models.Model):
    recipe = models.ForeignKey(
        Recipe, on_delete=models.CASCADE, related_name="ingredients"
    )
    ingredient = models.ForeignKey(Ingredient, on_delete=models.PROTECT)
    quantity_text = models.CharField(max_length=50)
    raw_text = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)

    # The line's mass, resolved when nutrition is computed. ``grams_method``
    # names how it was obtained (an exact mass, a USDA portion, or a standard
    # fallback) and ``grams_confidence`` how much that conversion can be
    # trusted. Persisting them makes the nutrition panel auditable line by line
    # instead of hiding the conversion inside the sum.
    grams = models.FloatField(
        null=True, blank=True, validators=[MinValueValidator(0)]
    )
    grams_method = models.CharField(max_length=30, blank=True)
    grams_detail = models.CharField(max_length=200, blank=True)
    grams_confidence = models.FloatField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )

    class Meta:
        ordering = ("position",)
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(grams__isnull=True)
                    | models.Q(grams__gt=0)
                )
                & confidence_or_null("grams_confidence"),
                name="recipe_ingredient_valid_grams",
            ),
        ]


class Nutrition(models.Model):
    recipe = models.OneToOneField(
        Recipe, on_delete=models.CASCADE, related_name="nutrition"
    )
    kcal = models.FloatField()
    protein_g = models.FloatField()
    carbs_g = models.FloatField()
    fat_g = models.FloatField()
    fiber_g = models.FloatField(default=0)
    method = models.CharField(
        max_length=20,
        choices=(("computed", "computed"), ("source", "source")),
        default="computed",
    )
    # How many ingredient lines the computation actually resolved. A partial
    # panel is a lower bound, so the ratio is part of the published figure.
    lines_used = models.PositiveIntegerField(default=0)
    lines_total = models.PositiveIntegerField(default=0)
    # Total mass of the ingredient lines that converted. It makes a panel
    # auditable: energy per 100 g should stay plausible, and a per-serving
    # weight that is far too small is a sign a conversion went wrong.
    weight_g = models.FloatField(default=0.0)
    # Combined confidence: ingredient coverage multiplied by the trust in each
    # gram conversion. Zero means nothing converted.
    confidence = models.FloatField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )
    # Stable codes such as "partial", "standard-weight" or "macro-mismatch".
    warnings = models.JSONField(default=list, blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(weight_g__gte=0)
                & (confidence_or_null("confidence")),
                name="nutrition_valid_values",
            ),
        ]


class NutritionReference(models.Model):
    """A nutrition panel printed by the recipe's own source.

    The published ``Nutrition`` row is always computed from the ingredients,
    so every recipe is measured the same way. The printed panel is kept beside
    it as ground truth for :mod:`recipes.management.commands.validate_nutrition`;
    it is not served as the recipe's nutrition figure.
    """

    recipe = models.OneToOneField(
        Recipe, on_delete=models.CASCADE, related_name="nutrition_reference"
    )
    kcal = models.FloatField()
    protein_g = models.FloatField(default=0.0)
    carbs_g = models.FloatField(default=0.0)
    fat_g = models.FloatField(default=0.0)
    fiber_g = models.FloatField(default=0.0)


class Substitution(models.Model):
    from_ingredient = models.ForeignKey(
        Ingredient, on_delete=models.CASCADE, related_name="subs_out"
    )
    to_ingredient = models.ForeignKey(
        Ingredient, on_delete=models.CASCADE, related_name="subs_in"
    )
    swap_note = models.CharField(max_length=200, blank=True)
