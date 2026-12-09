from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from .derived_foods import ensure_derived_foods
from .models import Ingredient

STARTER = "Sourdough starter (100% hydration)"


class SourdoughStarterTests(TestCase):
    def test_not_present_until_ensured(self):
        self.assertFalse(Ingredient.objects.filter(name=STARTER).exists())

    def test_starter_is_half_flour_half_water(self):
        ensure_derived_foods()
        ensure_derived_foods()
        record = Ingredient.objects.get(name=STARTER).nutrition.get()
        self.assertEqual((record.kcal, record.protein_g, record.carbs_g, record.serving_size_g), (182.0, 5.15, 38.15, 100.0))
        self.assertEqual(record.verification_status, "estimated")
        self.assertIn("all-purpose", record.source)

    def test_link_command_creates_it_before_reviews_apply(self):
        call_command("link_ingredients", stdout=StringIO(), stderr=StringIO())
        self.assertTrue(Ingredient.objects.filter(name=STARTER).exists())
