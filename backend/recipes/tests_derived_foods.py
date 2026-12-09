from django.test import TestCase

from .models import Ingredient


class SourdoughStarterTests(TestCase):
    def test_starter_is_half_flour_half_water(self):
        starter = Ingredient.objects.get(name="Sourdough starter (100% hydration)")
        record = starter.nutrition.get()
        self.assertEqual((record.kcal, record.protein_g, record.carbs_g, record.serving_size_g), (182.0, 5.15, 38.15, 100.0))
        self.assertEqual(record.verification_status, "estimated")
        self.assertIn("all-purpose", record.source)
