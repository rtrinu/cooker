"""Move "fl oz" from ingredient names back into the quantity.

The parser read units one word at a time, so "2 fluid ounces rum" became the
quantity "2" and the ingredient "fl oz rum" (815 Kaggle lines, mostly
drinks). recipes.units now reads the two-word unit whole; this fixes lines
imported before that. Run ``rematch_ingredients`` and ``recompute_nutrition``
afterwards.
"""

from django.db import migrations

PREFIX = "fl oz "


def split(apps, schema_editor):
    Ingredient = apps.get_model("recipes", "Ingredient")
    RecipeIngredient = apps.get_model("recipes", "RecipeIngredient")
    stale = set()
    lines = RecipeIngredient.objects.filter(
        ingredient__name__startswith=PREFIX
    ).select_related("ingredient")
    for line in lines:
        name = line.ingredient.name[len(PREFIX):].strip()
        if not name:
            continue
        stale.add(line.ingredient_id)
        line.ingredient, _ = Ingredient.objects.get_or_create(name=name)
        line.quantity_text = f"{line.quantity_text} fl oz".strip()[:50]
        line.save(update_fields=["ingredient", "quantity_text"])
    Ingredient.objects.filter(
        id__in=stale, recipeingredient__isnull=True, nutrition__isnull=True
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("recipes", "0020_decode_pdf_fraction_glyphs")]
    operations = [migrations.RunPython(split, migrations.RunPython.noop)]
