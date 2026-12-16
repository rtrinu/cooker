"""Drop decorative quotation marks from recipe names (see recipes.titles).

Slugs are left alone so existing links keep working.
"""

from django.db import migrations


def unquote(apps, schema_editor):
    from recipes.titles import unquote_name

    Recipe = apps.get_model("recipes", "Recipe")
    for recipe in Recipe.objects.filter(name__regex=r'["“”\'‘’]'):
        name = unquote_name(recipe.name)
        if name != recipe.name:
            recipe.name = name
            recipe.save(update_fields=["name"])


class Migration(migrations.Migration):
    dependencies = [("recipes", "0021_split_fluid_ounce_from_names")]
    operations = [migrations.RunPython(unquote, migrations.RunPython.noop)]
