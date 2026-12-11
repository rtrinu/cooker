"""Coverage fixes: better ingredient matching and more gram conversions."""

from django.test import TestCase

from .fixtures_nutrition import card, food
from .links import rank_candidates
from .matching import IngredientIndex, card_terms
from .models import IngredientLink
from .nutrition_ranges import line_range
from .units import parse_quantity


def top(name):
    ranked = rank_candidates(name, IngredientIndex())
    return ranked[0].ingredient.name if ranked else None


class CardTermsTests(TestCase):
    def test_food_word_is_the_last_word_before_comma_paren_or_alternative(self):
        self.assertEqual(card_terms("Fresh red bell peppers")[0], "pepper")
        self.assertEqual(card_terms("potatoes (firm/waxy)")[0], "potato")
        self.assertEqual(card_terms("Chicken breast or similar")[0], "breast")
        self.assertEqual(card_terms("Onions, chopped")[0], "onion")
        self.assertEqual(card_terms("cinnamon powder")[0], "cinnamon")

    def test_synonyms(self):
        self.assertEqual(card_terms("Beef Stock")[0], "broth")
        self.assertEqual(card_terms("cornflour")[0], "cornstarch")
        self.assertEqual(card_terms("Panko Breadcrumbs")[0], "crumb")
        self.assertEqual(card_terms("Bayleaf")[0], "bay")
        self.assertEqual(card_terms("scallions")[0], "onion")


class MatcherTests(TestCase):
    def setUp(self):
        food("Yellow rice with seasoning, dry packet mix, unprepared")
        food("Onions, raw")
        food("Onions, yellow, sauteed")
        food("Low-carb light beer")
        food("Tomatoes, red, ripe, raw")
        food("Tomatoes, red, ripe, canned, packed in tomato juice")
        food("Red wine")
        food("Peppers, sweet, red, raw")
        food("Peppers, hot chili, red, raw")
        food("Beef, cured, pastrami")
        food("Soup, beef broth, canned")
        food("Dry dessert wine")
        food("Leavening agents, yeast, baker's, active dry")
        food("Yeast extract spread")
        food("Leeks, (bulb and lower leaf-portion), raw")
        food("Parmesan cheese topping, fat free")
        food("Cheese, parmesan, hard")
        food("SMART SOUP, Indian Bean Masala")
        food("Spices, bay leaf")
        food("Cornstarch")
        food("Bread crumbs, dry, grated, plain")

    def test_matches_the_plain_food(self):
        cases = {
            "yellow onion": "Onions, raw",
            "Canned low-sodium diced tomatoes": "Tomatoes, red, ripe, canned, packed in tomato juice",
            "Fresh red bell peppers": "Peppers, sweet, red, raw",
            "Beef Stock": "Soup, beef broth, canned",
            "dry yeast": "Leavening agents, yeast, baker's, active dry",
            "leek": "Leeks, (bulb and lower leaf-portion), raw",
            "parmesan": "Cheese, parmesan, hard",
            "Bayleaf": "Spices, bay leaf",
            "cornflour": "Cornstarch",
            "Panko Breadcrumbs": "Bread crumbs, dry, grated, plain",
        }
        for card_name, expected in cases.items():
            self.assertEqual(top(card_name), expected, card_name)

    def test_plain_food_scores_above_the_launch_cutoff(self):
        for name in ("yellow onion", "leek", "Fresh red bell peppers", "dry yeast"):
            self.assertGreaterEqual(rank_candidates(name, IngredientIndex())[0].score, 0.6, name)

    def test_unrelated_food_scores_below_cutoff(self):
        ranked = rank_candidates("garam masala", IngredientIndex())
        self.assertTrue(all(c.score < 0.3 for c in ranked), ranked)


class SiblingMeasureTests(TestCase):
    """A food with no measures borrows those of a same-named row."""

    def setUp(self):
        self.bare = food("Garlic, raw", kcal=149)
        food("Garlic, raw (FDC 169230)", kcal=149, measures=[("tsp", 2.8), ("clove", 3)])
        self.garlic = card("Fresh garlic")
        IngredientLink.objects.create(source=self.garlic, target=self.bare, status="reviewed", score=1.0)

    def test_borrows_sibling_measure_and_widens(self):
        line = line_range(self.garlic, "2 tsp", "2 tsp fresh garlic")
        self.assertEqual(line.state, "estimated")
        self.assertEqual(tuple(round(g, 2) for g in line.grams), (4.76, 6.44))

    def test_bare_count_uses_sibling_count_measure(self):
        line = line_range(self.garlic, "3", "3 garlic")
        self.assertEqual(tuple(round(g, 2) for g in line.grams), (7.65, 10.35))


def self_linked(name, **kwargs):
    row = food(name, **kwargs)
    IngredientLink.objects.create(source=row, target=row, status="reviewed", score=1.0)
    return row


class CanTests(TestCase):
    def test_can_without_measure_uses_standard_can(self):
        milk = self_linked("Nuts, coconut milk, canned", kcal=200)
        line = line_range(milk, "1 can", "1 can coconut milk")
        self.assertEqual(line.state, "estimated")
        self.assertEqual(tuple(round(g) for g in line.grams), (340, 460))

    def test_tuna_can_is_not_guessed(self):
        tuna = self_linked("Fish, tuna, light, canned in water", kcal=100)
        self.assertEqual(line_range(tuna, "1 can", "1 can tuna").rule, "no weight")


class LostFractionOnlyTests(TestCase):
    def test_lone_glyph_is_a_fraction_of_one(self):
        quantity = parse_quantity("V cup")
        self.assertEqual((quantity.low, quantity.amount, quantity.high, quantity.unit), (0.25, 0.5, 0.75, "cup"))
        self.assertTrue(quantity.lost_fraction)
        self.assertIsNone(parse_quantity("cup").amount)


class SelfLinkTests(TestCase):
    def test_usda_row_named_on_the_line_is_not_widened_by_namesakes(self):
        milk = food("Milk, whole, 3.25% milkfat", kcal=61, measures=[("cup", 244)])
        powder = food("Milk, dry, whole", kcal=496)
        IngredientLink.objects.create(source=milk, target=milk, status="auto", score=1.0, candidates=[
            {"id": milk.pk, "name": milk.name, "score": 1.0},
            {"id": powder.pk, "name": powder.name, "score": 0.9},
        ])
        line = line_range(milk, "1 cup", "1 cup milk")
        self.assertEqual(tuple(round(v) for v in line.nutrients["kcal"]), (134, 164))


class StateWordTests(TestCase):
    def test_canned_card_prefers_canned_row(self):
        food("Beans, kidney, all types, mature seeds, raw")
        food("Beans, kidney, red, mature seeds, canned")
        self.assertEqual(top("canned kidney beans"), "Beans, kidney, red, mature seeds, canned")



class SpiceRowTests(TestCase):
    def test_spice_row_is_not_an_alternative_for_a_fresh_vegetable(self):
        food("Peppers, bell, red, raw")
        food("Spices, pepper, red or cayenne")
        ranked = rank_candidates("Fresh red bell pepper", IngredientIndex())
        self.assertEqual(ranked[0].ingredient.name, "Peppers, bell, red, raw")
        self.assertLess(ranked[1].score, ranked[0].score - 0.15)

    def test_spice_card_still_finds_the_spice(self):
        food("Peppers, sweet, red, raw")
        food("Spices, pepper, red or cayenne")
        self.assertEqual(top("cayenne pepper"), "Spices, pepper, red or cayenne")


class AlternativeFoodTests(TestCase):
    """An unconfirmed match spans only rows of the same food."""

    def auto_link(self, name, target, others):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="auto", score=0.97, candidates=[
            {"id": f.pk, "name": f.name, "score": 0.97 - 0.02 * i} for i, f in enumerate([target, *others])
        ])
        return row

    def test_other_food_is_not_an_alternative(self):
        avocado = food("Avocados, raw, all commercial varieties", kcal=160)
        hass = food("Avocado, Hass, peeled, raw", kcal=206)
        oil = food("Oil, avocado", kcal=884)
        row = self.auto_link("Fresh avocado", avocado, [hass, oil])
        low, high = line_range(row, "100 g", "100 g avocado").nutrients["kcal"]
        self.assertGreater(low, 150)
        self.assertLess(high, 250)

    def test_row_without_kcal_does_not_pull_low_to_zero(self):
        squash = food("Squash, winter, butternut, raw", kcal=45)
        unknown = food("Squash, spaghetti, raw", kcal=None)
        row = self.auto_link("butternut squash", squash, [unknown])
        low, _ = line_range(row, "100 g", "100 g squash").nutrients["kcal"]
        self.assertGreater(low, 40)


class DefaultFoodLineTests(TestCase):
    """A bare everyday name means that one food, not its namesakes."""

    def test_default_food_does_not_span_namesakes(self):
        whole = food("Egg, whole, raw, fresh", kcal=143)
        yolk = food("Egg, yolk, raw, fresh", kcal=322)
        row = card("egg")
        IngredientLink.objects.create(source=row, target=whole, status="auto", score=1.0, candidates=[
            {"id": whole.pk, "name": whole.name, "score": 1.0},
            {"id": yolk.pk, "name": yolk.name, "score": 0.97},
        ])
        low, high = line_range(row, "100 g", "100 g egg").nutrients["kcal"]
        self.assertEqual((round(low), round(high)), (129, 157))


class DrainedTests(TestCase):
    """A "drained" line of a with-liquid canned row uses the drained row."""

    def setUp(self):
        self.canned = food("Beans, black, mature seeds, canned, low sodium", kcal=91, measures=[("cup", 240)])
        food("Beans, black, canned, sodium added, drained and rinsed", kcal=115)
        self.beans = card("canned black beans")
        IngredientLink.objects.create(source=self.beans, target=self.canned, status="reviewed", score=1.0)

    def test_drained_line_uses_drained_weight_and_row(self):
        line = line_range(self.beans, "1 cup", "Canned low-sodium black beans, drained, rinsed")
        self.assertEqual((line.state, line.rule), ("estimated", "drained weight"))
        self.assertEqual(tuple(round(g) for g in line.grams), (143, 193))
        self.assertEqual(tuple(round(v) for v in line.nutrients["kcal"]), (164, 222))

    def test_undrained_line_is_unchanged(self):
        line = line_range(self.beans, "1 cup", "1 cup canned black beans")
        self.assertEqual(tuple(round(g) for g in line.grams), (240, 240))


class DataVarianceFloorTests(TestCase):
    """Even a measured, reviewed line spans at least ±10%: USDA averages vary."""

    def test_exact_line_gets_ten_percent_floor(self):
        lentils = food("Lentils, raw", kcal=100, measures=[("cup", 200)])
        IngredientLink.objects.create(source=lentils, target=lentils, status="reviewed", score=1.0)
        line = line_range(lentils, "1 cup", "1 cup lentils")
        self.assertEqual(line.state, "calculated")
        self.assertEqual(tuple(round(v) for v in line.nutrients["kcal"]), (180, 220))


class DefaultFoodTests(TestCase):
    """A bare everyday name means the everyday form, not a namesake."""

    def setUp(self):
        for name in (
            "Egg, yolk, raw, fresh",
            "Egg, whole, raw, fresh",
            "Sugars, brown",
            "Sugars, granulated",
            "Milk, sheep, fluid",
            "Milk, whole, 3.25% milkfat, with added vitamin D",
            "Oil, corn, peanut, and olive",
            "Oil, olive, salad or cooking",
            "Carob flour",
            "Wheat flour, white, all-purpose, enriched, bleached",
            "Water convolvulus,raw",
            "Beverages, water, tap, drinking",
            "Lemon peel, raw",
            "Lemons, raw, without peel",
        ):
            food(name)

    def test_bare_names_pick_the_everyday_food(self):
        cases = {
            "egg": "Egg, whole, raw, fresh",
            "Eggs": "Egg, whole, raw, fresh",
            "Sugar": "Sugars, granulated",
            "milk": "Milk, whole, 3.25% milkfat, with added vitamin D",
            "Olive oil": "Oil, olive, salad or cooking",
            "extra virgin olive oil": "Oil, olive, salad or cooking",
            "flour": "Wheat flour, white, all-purpose, enriched, bleached",
            "all-purpose flour": "Wheat flour, white, all-purpose, enriched, bleached",
            "water": "Beverages, water, tap, drinking",
            "lemon": "Lemons, raw, without peel",
        }

        for name, expected in cases.items():
            with self.subTest(name=name):
                ranked = rank_candidates(name, IngredientIndex())
                self.assertEqual(ranked[0].ingredient.name, expected)
                self.assertEqual(ranked[0].score, 1.0)

    def test_qualified_names_still_use_the_scorer(self):
        self.assertEqual(top("brown sugar"), "Sugars, brown")
        self.assertEqual(top("egg yolk"), "Egg, yolk, raw, fresh")


class NoAmountTests(TestCase):
    """Lines with no amount: herbs are negligible, cooking fat is assumed."""

    def linked(self, name, target):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="reviewed", score=1.0)
        return row

    def test_fresh_herb_without_amount_is_negligible(self):
        parsley = food("Parsley, fresh", kcal=36)
        for name in ("Chopped parsley", "Chives", "Fresh dill", "Cilantro", "Herbes de Provence"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, parsley), "", name)
                self.assertEqual(line.state, "negligible")

    def test_herb_with_amount_is_still_measured(self):
        parsley = food("Parsley, fresh", kcal=36, measures=[("cup", 60)])
        line = line_range(self.linked("Chopped parsley", parsley), "1 cup", "1 cup parsley")
        self.assertNotEqual(line.state, "negligible")

    def test_cooking_fat_without_amount_assumes_one_to_three_tablespoons(self):
        butter = food("Butter, salted", kcal=717)
        for name in ("butter", "Olive oil", "Oil, sesame, salad or cooking", "butter or lard"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, butter), "", name)
                self.assertEqual(line.state, "estimated")
                self.assertIn("assumed 1-3 tbsp", line.rule)
                self.assertEqual(line.grams, (14.0, 42.0))

    def test_frying_wording_keeps_the_frying_rule(self):
        oil = food("Oil, canola", kcal=884)
        line = line_range(self.linked("Oil", oil), "", "Oil for frying")
        self.assertIn("frying oil", line.rule)

    def test_nut_butter_without_amount_stays_blocked(self):
        nut = food("Peanut butter, smooth style", kcal=588)
        line = line_range(self.linked("peanut butter", nut), "", "peanut butter")
        self.assertEqual((line.state, line.rule), ("blocked", "no amount"))


class LowImpactNoAmountTests(TestCase):
    """Flavourings and toppings with no amount get a small assumed amount."""

    def linked(self, name, target):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="reviewed", score=1.0)
        return row

    def test_flavouring_without_amount_assumes_up_to_three_tablespoons(self):
        juice = food("Lemon juice, raw", kcal=22)
        for name in ("lemon juice", "juice of 1 lemon", "Lime Juice", "vinegar", "Tabasco", "Fish sauce", "Dijon mustard", "Capers"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, juice), "", name)
                self.assertEqual((line.state, line.rule), ("estimated", "assumed flavouring (up to 3 tbsp)"))
                self.assertEqual(line.grams, (0.0, 45.0))

    def test_topping_without_amount_assumes_up_to_one_tablespoon(self):
        sugar = food("Sugars, powdered", kcal=389)
        for name in ("Powdered sugar", "icing sugar", "vanilla sugar", "Sugar, cinnamon", "sprinkles", "sesame seeds"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, sugar), "", name)
                self.assertEqual((line.state, line.rule), ("estimated", "assumed topping (up to 1 tbsp)"))
                self.assertEqual(line.grams, (0.0, 15.0))

    def test_substantial_foods_without_amount_stay_blocked(self):
        onion = food("Onions, raw", kcal=40)
        for name in ("onions", "chicken stock", "Mayo and mustard", "sugar", "Canned Whole Peeled Tomatoes"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, onion), "", name)
                self.assertEqual((line.state, line.rule), ("blocked", "no amount"))

    def test_flavouring_with_an_amount_is_measured(self):
        juice = food("Lemon juice, raw", kcal=22, measures=[("tbsp", 15)])
        line = line_range(self.linked("lemon juice", juice), "2 tbsp", "2 tbsp lemon juice")
        self.assertNotIn("assumed", line.rule)


class PeelTests(TestCase):
    """Grated peel or zest with no amount is negligible; candied peel is not."""

    def linked(self, name, target):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="reviewed", score=1.0)
        return row

    def test_zest_and_peel_without_amount_are_negligible(self):
        peel = food("Lemon peel, raw", kcal=47)
        for name in ("Zest of 3 oranges", "grated lemon peel", "orange rind", "Zest of 1 clementine"):
            with self.subTest(name=name):
                self.assertEqual(line_range(self.linked(name, peel), "", name).state, "negligible")

    def test_candied_peel_without_amount_stays_blocked(self):
        candied = food("Candied fruit", kcal=322)
        line = line_range(self.linked("candied orange peel", candied), "", "candied orange peel")
        self.assertEqual((line.state, line.rule), ("blocked", "no amount"))


class CookingSprayTests(TestCase):
    """A coat of cooking spray is a few grams of oil at most."""

    def linked(self, name, target):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="reviewed", score=1.0)
        return row

    def test_spray_without_amount_assumes_up_to_one_teaspoon(self):
        oil = food("Oil, canola", kcal=884)
        for name in ("nonstick cooking spray", "Cooking Spray", "sprays of nonstick vegetable spray", "olive oil cooking spray"):
            with self.subTest(name=name):
                line = line_range(self.linked(name, oil), "", name)
                self.assertEqual((line.state, line.rule), ("estimated", "assumed spray (up to 1 tsp)"))
                self.assertEqual(line.grams, (0.0, 5.0))

    def test_spray_counted_without_a_unit_is_the_same_assumption(self):
        oil = food("Oil, canola", kcal=884)
        line = line_range(self.linked("cooking spray", oil), "1", "cooking spray, as needed")
        self.assertEqual((line.state, line.grams), ("estimated", (0.0, 5.0)))

    def test_non_spray_fat_keeps_its_own_rule(self):
        oil = food("Oil, canola", kcal=884)
        line = line_range(self.linked("canola oil", oil), "", "canola oil")
        self.assertEqual(line.rule, "assumed 1-3 tbsp")


class NameVariantTests(TestCase):
    """A name with no usable match is retried as each of its alternatives."""

    def setUp(self):
        food("Macaroni, dry, enriched")
        food("Parsley, fresh")
        food("Peppers, jalapeno, raw")
        food("Squash, summer, zucchini, includes skin, raw")
        food("Broccoli, raw")
        food("Wine, table, white")

    def test_each_alternative_is_tried(self):
        self.assertEqual(top("rotini or macaroni"), "Macaroni, dry, enriched")
        self.assertEqual(top("Sherry or regular white wine"), "Wine, table, white")

    def test_a_real_word_is_not_respelt_into_another_food(self):
        food("Cherries, sweet, raw")
        self.assertIsNone(top("sherry"))

    def test_unknown_words_stay_unmatched(self):
        self.assertIsNone(top("za'atar"))
        self.assertIsNone(top("rennet"))
