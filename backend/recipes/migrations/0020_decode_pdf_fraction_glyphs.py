"""Decode the fraction letters left in USDA home-card quantities and steps.

The importer now reads L, M, V, W and X as fractions (see recipes.pdf); this
fixes lines imported before that. Run ``recompute_nutrition`` afterwards.
"""

import re

from django.db import migrations

GLYPHS = {"L": "⅓", "M": "⅔", "V": "⅛", "W": "⅜", "X": "⅝"}
TOKEN = re.compile(r"(?<![^\s\d])([LMVWX])(?=[\s-]|$)")


def decode(apps, schema_editor):
    RecipeIngredient = apps.get_model("recipes", "RecipeIngredient")
    lines = RecipeIngredient.objects.filter(
        recipe__collection="usda-team-nutrition",
        quantity_text__regex=r"(^|[ 0-9])[LMVWX]( |-|$)",
    )
    for line in lines:
        line.quantity_text = TOKEN.sub(lambda m: GLYPHS[m.group(1)], line.quantity_text)
        line.save(update_fields=["quantity_text"])

    from recipes.pdf import decode_amount_glyphs

    Recipe = apps.get_model("recipes", "Recipe")
    for recipe in Recipe.objects.filter(collection="usda-team-nutrition"):
        directions = decode_amount_glyphs(recipe.directions or "")
        if directions != recipe.directions:
            recipe.directions = directions
            recipe.save(update_fields=["directions"])


class Migration(migrations.Migration):
    dependencies = [("recipes", "0019_recipe_is_pescatarian")]
    operations = [migrations.RunPython(decode, migrations.RunPython.noop)]
