from django.test import TestCase

from .models import Ingredient
from .units import parse_quantity, resolve_grams


class FoodItemWeightTests(TestCase):
    """Whole items weighed by USDA's portion for that food, when the row has none."""

    def grams(self, food_name, quantity, context=""):
        food = Ingredient.objects.create(name=food_name)
        conversion = resolve_grams(food, parse_quantity(quantity), context)
        return None if conversion is None else round(conversion.grams, 1)

    def test_whole_items_use_the_usda_portion(self):
        cases = (
            ("Oranges, raw, all commercial varieties", "1", 131.0),
            ("Leeks, (bulb and lower leaf-portion), raw", "2", 178.0),
            ("Fennel, bulb, raw", "1", 234.0),
            ("Peppers, sweet, red, raw", "1", 119.0),
            ("Kiwifruit, green, raw", "3", 207.0),
            ("Squash, summer, zucchini, includes skin, raw", "2", 392.0),
            ("Leavening agents, yeast, baker's, active dry", "1", 7.0),
        )
        for food, quantity, grams in cases:
            with self.subTest(food=food):
                self.assertEqual(self.grams(food, quantity), grams)

    def test_size_word_scales_the_item(self):
        self.assertEqual(self.grams("Fennel, bulb, raw", "2 small"), 374.4)

    def test_a_head_uses_the_usda_head_portion(self):
        self.assertEqual(self.grams("Cabbage, green, raw", "1 head"), 908.0)
        self.assertEqual(self.grams("Cauliflower, raw", "1 head"), 588.0)

    def test_the_item_must_be_the_matched_food(self):
        # "1 orange" matched to orange peel is a bad match, not a whole orange.
        self.assertIsNone(self.grams("Orange peel, raw", "1", "orange"))
        self.assertIsNone(self.grams("Chili with beans, microwavable bowls", "2", "bell peppers"))
