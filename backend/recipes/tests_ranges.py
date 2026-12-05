from django.test import SimpleTestCase

from .estimate_rules import Portion, amount_rule_for, is_negligible, portion_for


class EstimateRulesTests(SimpleTestCase):
    def test_negligible_names(self):
        for name in ("salt", "Kosher salt", "water", "black pepper", "dried oregano"):
            self.assertTrue(is_negligible(name), name)
        for name in ("red bell pepper", "butter", "olive oil", "sugar"):
            self.assertFalse(is_negligible(name), name)
        self.assertTrue(is_negligible("chili powder", "to taste"))

    def test_amount_rules(self):
        frying = amount_rule_for("vegetable oil", "for deep frying")
        self.assertEqual(frying.name, "frying oil")
        self.assertEqual((frying.share_low, frying.share_high), (0.10, 0.20))
        self.assertEqual(amount_rule_for("butter", "for greasing the pan").grams_high, 14)
        self.assertIsNone(amount_rule_for("butter", "melted"))

    def test_portions(self):
        self.assertEqual(portion_for("Chicken Curry Casserole"), Portion(280, 420))
        self.assertEqual(portion_for("Banana Bread"), Portion(40, 60))
        self.assertEqual(portion_for("Black Bean Soup"), Portion(300, 450))
