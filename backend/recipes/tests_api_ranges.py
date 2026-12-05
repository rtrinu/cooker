from django.test import TestCase, override_settings
from ninja.testing import TestClient

from .api import api
from .fixtures_nutrition import food, recipe
from .models import IngredientLink, Nutrition, NutritionRange, Recipe
from .range_store import store_ranges

client = TestClient(api)


def ranged(slug, low, high, status="estimated"):
    dish = Recipe.objects.create(slug=slug, name=slug.title(), servings=2)
    NutritionRange.objects.create(
        recipe=dish,
        status=status,
        ranges={"dish": {"kcal": [low * 2, high * 2]}, "serving": {"kcal": [low, high]},
                "servings": [2, 2], "servings_estimated": False, "weight_g": [500, 500]},
        kcal_low=None if status == "insufficient" else low,
        kcal_high=None if status == "insufficient" else high,
        protein_low=None if status == "insufficient" else 10,
        protein_high=None if status == "insufficient" else 12,
    )
    return dish


def slugs(response):
    return [item["slug"] for item in response.json()["items"]]


class RangeApiTests(TestCase):
    def test_flag_off_keeps_old_fields(self):
        dish = ranged("stew", 500, 650)
        Nutrition.objects.create(recipe=dish, kcal=480, protein_g=9, carbs_g=1, fat_g=1, fiber_g=0,
                                 lines_used=1, lines_total=2)
        body = client.get("/recipes/slug/stew").json()
        self.assertEqual(body["nutrition"]["kcal"], 480)
        self.assertFalse(body["nutrition_ranges"]["live"])
        # flag off, the old lower-bound filter still decides
        self.assertIn("stew", slugs(client.get("/recipes/?kcal_max=600")))

    @override_settings(NUTRITION_RANGES_LIVE=True)
    def test_flag_on_max_uses_high(self):
        ranged("stew", 500, 650)
        self.assertNotIn("stew", slugs(client.get("/recipes/?kcal_max=600")))
        self.assertIn("stew", slugs(client.get("/recipes/?kcal_max=700")))
        self.assertTrue(client.get("/recipes/slug/stew").json()["nutrition_ranges"]["live"])

    @override_settings(NUTRITION_RANGES_LIVE=True)
    def test_flag_on_min_uses_low(self):
        ranged("stew", 500, 650)
        self.assertNotIn("stew", slugs(client.get("/recipes/?kcal_min=550")))
        self.assertIn("stew", slugs(client.get("/recipes/?kcal_min=450")))

    @override_settings(NUTRITION_RANGES_LIVE=True)
    def test_insufficient_hidden_and_counted(self):
        ranged("mystery", 0, 0, status="insufficient")
        self.assertNotIn("mystery", slugs(client.get("/recipes/?kcal_max=600")))
        self.assertEqual(client.get("/recipes/nutrition-hidden?kcal_max=600").json(), {"count": 1})
        self.assertIn("mystery", slugs(client.get("/recipes/")))

    def test_line_states_in_detail(self):
        lentils = food("Lentils, raw", kcal=100, measures=[("cup", 200)])
        IngredientLink.objects.create(source=lentils, target=lentils, status="reviewed", score=1,
                                      candidates=[{"id": lentils.pk, "name": lentils.name, "score": 1}])
        dish = recipe(lines=[(lentils, "1 cup", "1 cup lentils")])
        dish.slug = "lentil-dish"
        dish.save()
        store_ranges(dish)
        line = client.get("/recipes/slug/lentil-dish").json()["ingredients"][0]
        self.assertEqual((line["range_state"], line["range_rule"]), ("calculated", "measured"))

    def test_stats_reports_switch(self):
        self.assertFalse(client.get("/stats").json()["nutrition_live"])
