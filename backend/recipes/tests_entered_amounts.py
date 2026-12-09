import json
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase

from .entered_amounts import apply_entered_amounts
from .fixtures_nutrition import card, recipe
from .models import Recipe, RecipeIngredient


class EnteredAmountTests(TestCase):
    """Amounts the owner typed in for lines whose source gave none."""

    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name, "entered_amounts.json")
        rice = card("Rice")
        self.dish = recipe(name="Arroz chaufa", lines=[(rice, "", "Rice")])
        Recipe.objects.filter(pk=self.dish.pk).update(slug="pdr-arroz-chaufa")

    def write(self, entries):
        self.path.write_text(json.dumps(entries), encoding="utf8")

    def line(self):
        return RecipeIngredient.objects.get(recipe=self.dish)

    def test_fills_an_empty_quantity(self):
        self.write([{"recipe": "pdr-arroz-chaufa", "line": "Rice", "quantity": "2 cups"}])

        applied, warnings = apply_entered_amounts(self.path)

        self.assertEqual((applied, warnings), (1, []))
        self.assertEqual(self.line().quantity_text, "2 cups")

    def test_never_overwrites_an_amount_from_the_source(self):
        RecipeIngredient.objects.filter(recipe=self.dish).update(quantity_text="1 cup")
        self.write([{"recipe": "pdr-arroz-chaufa", "line": "Rice", "quantity": "2 cups"}])

        applied, _ = apply_entered_amounts(self.path)

        self.assertEqual(applied, 0)
        self.assertEqual(self.line().quantity_text, "1 cup")

    def test_unknown_line_is_a_warning(self):
        self.write([{"recipe": "pdr-gone", "line": "Rice", "quantity": "2 cups"}])

        applied, warnings = apply_entered_amounts(self.path)

        self.assertEqual(applied, 0)
        self.assertEqual(len(warnings), 1)

    def test_missing_file_applies_nothing(self):
        self.assertEqual(apply_entered_amounts(self.path), (0, []))

    def test_link_command_applies_them(self):
        self.write([{"recipe": "pdr-arroz-chaufa", "line": "Rice", "quantity": "2 cups"}])

        with patch("recipes.entered_amounts.ENTERED_AMOUNTS", self.path):
            call_command("link_ingredients", stdout=StringIO(), stderr=StringIO())

        self.assertEqual(self.line().quantity_text, "2 cups")
