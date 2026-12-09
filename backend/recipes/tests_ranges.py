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


from django.test import TestCase  # noqa: E402

from .fixtures_nutrition import card, food  # noqa: E402
from .models import IngredientLink  # noqa: E402
from .nutrition_ranges import line_range, recipe_ranges  # noqa: E402


def linked(name, target, status="reviewed", candidates=None):
    """A card row linked to ``target`` with the given review status."""
    row = card(name)
    IngredientLink.objects.create(
        source=row,
        target=target,
        status=status,
        score=1.0,
        candidates=candidates if candidates is not None else [{"id": target.pk, "name": target.name, "score": 1.0}],
    )
    return row


class RangeEngineTests(TestCase):
    def setUp(self):
        self.lentils = food("Lentils, raw", kcal=100, measures=[("cup", 200)])
        self.card_lentils = linked("lentils", self.lentils)

    def kcal(self, line):
        return tuple(round(v, 1) for v in line.nutrients["kcal"])

    def test_measured_reviewed_line_spans_only_the_data_floor(self):
        line = line_range(self.card_lentils, "1 cup", "1 cup lentils")
        self.assertEqual(line.state, "calculated")
        self.assertEqual(self.kcal(line), (180.0, 220.0))

    def test_standard_weight_widens_15_percent(self):
        sugar = linked("sugar", food("Sugars, granulated", kcal=100))
        line = line_range(sugar, "1 cup", "1 cup sugar")
        self.assertEqual(line.state, "estimated")
        low, high = line.grams
        self.assertAlmostEqual(low / high, 0.85 / 1.15)
        self.assertIn("standard weight", line.rule)

    def test_printed_range_widens_grams(self):
        line = line_range(self.card_lentils, "2-3 cups", "2-3 cups lentils")
        self.assertEqual(tuple(round(g) for g in line.grams), (400, 600))
        self.assertEqual(line.state, "estimated")

    def test_unconfirmed_match_spans_candidates(self):
        a, b = food("Beans, a", kcal=100), food("Beans, b", kcal=140)
        beans = linked("beans", a, status="auto", candidates=[
            {"id": a.pk, "name": a.name, "score": 0.9},
            {"id": b.pk, "name": b.name, "score": 0.8},
        ])
        line = line_range(beans, "100 g", "100 g beans")
        self.assertEqual(self.kcal(line), (100.0, 140.0))
        self.assertEqual(line.rule, "unconfirmed match")

    def test_frying_oil_share(self):
        oil = linked("vegetable oil", food("Oil, vegetable", kcal=884, measures=[("cup", 218)]))
        line = line_range(oil, "2 cups", "2 cups vegetable oil, for frying")
        self.assertEqual(tuple(round(g, 1) for g in line.grams), (43.6, 87.2))
        self.assertEqual(line.rule, "frying oil")

    def test_rejected_link_blocks(self):
        mystery = linked("mystery", self.lentils, status="rejected")
        result = recipe_ranges([(mystery, "1 cup", "1 cup mystery")], 2, "Dish")
        self.assertEqual(result.status, "insufficient")
        self.assertEqual(result.lines[0].state, "blocked")

    def test_all_negligible_is_insufficient(self):
        lines = [(card("salt"), "1 tsp", "1 tsp salt"), (card("water"), "2 cups", "2 cups water")]
        result = recipe_ranges(lines, 2, "Brine")
        self.assertEqual(result.status, "insufficient")
        self.assertEqual({line.state for line in result.lines}, {"negligible"})

    def test_too_wide_is_insufficient(self):
        a = food("Nuts, a", kcal=100)
        wide = linked("nuts", a, status="auto", candidates=[
            {"id": a.pk, "name": a.name, "score": 0.9},
            {"id": food("Nuts, b", kcal=160).pk, "name": "Nuts, b", "score": 0.85},
        ])
        narrow = linked("seeds", a, status="auto", candidates=[
            {"id": a.pk, "name": a.name, "score": 0.9},
            {"id": food("Seeds, b", kcal=125).pk, "name": "Seeds, b", "score": 0.85},
        ])
        self.assertEqual(recipe_ranges([(wide, "100 g", "100 g nuts")], 1, "Bowl").status, "insufficient")
        self.assertEqual(recipe_ranges([(narrow, "100 g", "100 g seeds")], 1, "Bowl").status, "estimated")

    def test_estimated_servings_from_weight(self):
        beef = linked("beef", food("Beef, stew meat", kcal=100))
        result = recipe_ranges([(beef, "1500 g", "1500 g beef")], None, "Beef Stew")
        self.assertTrue(result.servings_estimated)
        self.assertAlmostEqual(result.servings[0], 1500 / 450)
        self.assertAlmostEqual(result.servings[1], 5.0)
        self.assertAlmostEqual(result.serving["kcal"][1], 1650 / (1500 / 450))

    def test_single_serving_suspect_when_heavy(self):
        beef = linked("beef", food("Beef, stew meat", kcal=100))
        heavy = recipe_ranges([(beef, "900 g", "900 g beef")], 1, "Beef Stew")
        light = recipe_ranges([(beef, "400 g", "400 g beef")], 1, "Beef Stew")
        self.assertTrue(heavy.servings_estimated)
        self.assertEqual((light.servings, light.servings_estimated), ((1, 1), False))


from .fixtures_nutrition import recipe as make_recipe  # noqa: E402
from .models import Nutrition, NutritionRange  # noqa: E402
from .range_store import recompute_for_ingredients, store_ranges  # noqa: E402


class RangeStoreTests(TestCase):
    def setUp(self):
        self.lentils = linked("lentils", food("Lentils, raw", kcal=100, measures=[("cup", 200)]))

    def test_store_ranges_writes_filter_columns(self):
        dish = make_recipe(servings=2, lines=[(self.lentils, "1 cup", "1 cup lentils")])
        store_ranges(dish)
        n = NutritionRange.objects.get(recipe=dish)
        self.assertEqual((n.kcal_low, n.kcal_high, n.status), (90, 110, "calculated"))
        self.assertEqual(dish.ingredients.get().range_state, "calculated")

    def test_store_ranges_insufficient_clears_columns(self):
        mystery = linked("mystery", food("Mystery, raw"), status="rejected")
        dish = make_recipe(lines=[(mystery, "1 cup", "1 cup mystery")])
        store_ranges(dish)
        n = NutritionRange.objects.get(recipe=dish)
        self.assertEqual(n.status, "insufficient")
        self.assertIsNone(n.kcal_low)

    def test_recompute_for_ingredients_touches_only_users(self):
        make_recipe(name="Uses", lines=[(self.lentils, "1 cup", "1 cup lentils")])
        make_recipe(name="Other", lines=[(linked("rice", food("Rice")), "1 cup", "1 cup rice")])
        self.assertEqual(recompute_for_ingredients([self.lentils.pk]), 1)

    def test_old_panel_untouched(self):
        dish = make_recipe(lines=[(self.lentils, "1 cup", "1 cup lentils")])
        store_ranges(dish)
        self.assertFalse(Nutrition.objects.filter(recipe=dish).exists())
        self.assertEqual(NutritionRange.objects.get(recipe=dish).ranges["dish"]["kcal"], [180, 220])
