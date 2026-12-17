from django.test import TestCase
from ninja.testing import TestClient

from .api import api
from .models import Ingredient, Nutrition, Recipe, RecipeIngredient


class ApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.flour = Ingredient.objects.create(
            name="Flour", category="baking", aliases=["all-purpose flour"]
        )
        cls.sugar = Ingredient.objects.create(name="Sugar", category="baking")

        cls.recipe = Recipe.objects.create(
            slug="test-cake",
            name="Test Cake",
            description="A cake for tests.",
            servings=8,
            category="dessert",
            tags=["cake", "sweet"],
            directions="Mix and bake.",
            collection="test-collection",
        )
        RecipeIngredient.objects.create(
            recipe=cls.recipe,
            ingredient=cls.flour,
            quantity_text="2 cups",
            position=1,
            grams=250.0,
            grams_method="measure",
            grams_detail="1 cup = 125 g",
            grams_confidence=0.9,
        )
        RecipeIngredient.objects.create(
            recipe=cls.recipe,
            ingredient=cls.sugar,
            quantity_text="1 cup",
            position=2,
        )
        Nutrition.objects.create(
            recipe=cls.recipe,
            kcal=250,
            protein_g=3,
            carbs_g=40,
            fat_g=9,
            fiber_g=1,
        )

    def setUp(self):
        self.client = TestClient(api)

    def test_health(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"ok": True})

    def test_list_recipes(self):
        response = self.client.get("/recipes/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["count"], 1)
        self.assertEqual(payload["items"][0]["name"], "Test Cake")
        self.assertEqual(payload["items"][0]["nutrition"]["kcal"], 250)

    def test_finder_ranks_partial_matches(self):
        response = self.client.get(
            "/recipes/finder", query_params={"ingredients": "flour, salt"}
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["count"], 1)
        hit = payload["items"][0]
        self.assertEqual(hit["recipe"]["name"], "Test Cake")
        self.assertEqual(hit["matched"], ["flour"])
        self.assertEqual(hit["missing"], ["Sugar"])
        self.assertEqual(hit["matched_ingredients"], 1)
        self.assertEqual(hit["total_ingredients"], 2)
        self.assertEqual(payload["unmatched"], ["salt"])

    def _recipe_with(self, name, ingredient_names, nutrition=False):
        recipe = Recipe.objects.create(name=name, servings=1)
        for position, ingredient_name in enumerate(ingredient_names, 1):
            ingredient, _ = Ingredient.objects.get_or_create(name=ingredient_name)
            RecipeIngredient.objects.create(
                recipe=recipe,
                ingredient=ingredient,
                quantity_text="1",
                position=position,
            )
        if nutrition:
            Nutrition.objects.create(
                recipe=recipe, kcal=1, protein_g=1, carbs_g=1, fat_g=1
            )
        return recipe

    def _finder(self, **params):
        return self.client.get("/recipes/finder", query_params=params).json()

    def test_finder_counts_water_as_already_in_the_kitchen(self):
        recipe = self._recipe_with("Dough", ["Flour", "Beverages, water, tap, drinking"])
        RecipeIngredient.objects.filter(recipe=recipe, position=2).update(
            raw_text="1 cup warm water (110 degrees F)"
        )
        rose = self._recipe_with("Syrup", ["Sugar", "Water, bottled, generic"])
        RecipeIngredient.objects.filter(recipe=rose, position=2).update(
            raw_text="1 teaspoon rose water"
        )
        # Water alone never puts a recipe on the list.
        self.assertEqual(self._finder(ingredients="salt")["count"], 0)
        hits = {hit["recipe"]["name"]: hit for hit in self._finder(ingredients="flour, sugar")["items"]}
        self.assertEqual(hits["Dough"]["missing"], [])
        self.assertEqual(hits["Dough"]["matched_ingredients"], 2)
        # "rose water" matched to bottled water is still something to buy.
        self.assertEqual(hits["Syrup"]["matched_ingredients"], 1)
        detail = self.client.get(f"/recipes/{recipe.pk}").json()
        self.assertEqual([line["household"] for line in detail["ingredients"]], [False, True])

    def test_finder_keeps_compound_foods_apart(self):
        self._recipe_with("Reeses Brownies", ["Brownie mix", "Peanut butter cups"])
        self._recipe_with("Toast", ["Bread", "Butter, salted"])
        # Butter isn't peanut butter cups, and peanut butter isn't butter.
        self.assertEqual(self._finder(ingredients="butter")["count"], 1)
        names = [hit["recipe"]["name"] for hit in self._finder(ingredients="peanut butter")["items"]]
        self.assertEqual(names, ["Reeses Brownies"])

    def test_finder_sees_ingredient_and_line_changes_after_a_search(self):
        self.assertEqual(self._finder(ingredients="cocoa")["count"], 0)
        # A save goes through Django's signals...
        cocoa = Ingredient.objects.create(name="Cocoa")
        RecipeIngredient.objects.create(recipe=self.recipe, ingredient=cocoa, position=3)
        self.assertEqual(self._finder(ingredients="cocoa")["count"], 1)
        # ...while bulk writes, like the importers' and rematch's, do not.
        Ingredient.objects.filter(pk=self.sugar.pk).update(aliases=["caster sugar"])
        hit = self._finder(ingredients="caster")["items"][0]
        self.assertEqual(hit["matched"], ["caster"])
        RecipeIngredient.objects.filter(ingredient=cocoa).update(ingredient=self.flour)
        self.assertEqual(self._finder(ingredients="cocoa")["count"], 0)

    def _finder_panel(self, recipe, kcal, protein, used=1, total=1):
        Nutrition.objects.create(
            recipe=recipe, kcal=kcal, protein_g=protein, carbs_g=0, fat_g=0,
            lines_used=used, lines_total=total,
        )

    def _names(self, **params):
        return [i["recipe"]["name"] for i in self._finder(**params)["items"]]

    def test_finder_filters_by_diet_and_cuisine(self):
        tacos = self._recipe_with("Tacos", ["Egg", "Tortilla"])
        Recipe.objects.filter(pk=tacos.pk).update(cuisine="mexican", is_halal=True)
        omelette = self._recipe_with("Omelette", ["Egg"])
        Recipe.objects.filter(pk=omelette.pk).update(is_halal=True)
        self._recipe_with("Carbonara", ["Egg", "Bacon"])

        self.assertEqual(self._names(ingredients="egg", diet="halal"), ["Omelette", "Tacos"])
        self.assertEqual(self._names(ingredients="egg", cuisine="mexican"), ["Tacos"])
        response = self.client.get(
            "/recipes/finder", query_params={"ingredients": "egg", "diet": "kosher"}
        )
        self.assertEqual(response.status_code, 400)

    def test_finder_limits_are_for_the_whole_recipe(self):
        # 300 kcal a serving for 4 is a 1,200 kcal dish.
        stew = self._recipe_with("Stew", ["Egg", "Beef"])
        Recipe.objects.filter(pk=stew.pk).update(servings=4)
        self._finder_panel(stew, kcal=300, protein=10)
        # No serving count: the panel is already the whole dish.
        cake = Recipe.objects.create(name="Cake")
        RecipeIngredient.objects.create(
            recipe=cake, ingredient=Ingredient.objects.get_or_create(name="Egg")[0],
            quantity_text="1", position=1,
        )
        self._finder_panel(cake, kcal=900, protein=60)
        # A lower bound under the maximum may still pass; no panel can't be judged.
        partial = self._recipe_with("Partial", ["Egg", "Mystery"])
        self._finder_panel(partial, kcal=500, protein=5, used=1, total=2)
        self._recipe_with("Unmeasured", ["Egg"])

        self.assertEqual(
            self._names(ingredients="egg", kcal_max=1000), ["Cake", "Partial"]
        )
        # 500 kcal measured so far could still reach 1,000.
        self.assertEqual(
            self._names(ingredients="egg", kcal_min=1000), ["Partial", "Stew"]
        )
        self.assertEqual(
            sorted(self._names(ingredients="egg", protein_min=40)),
            ["Cake", "Partial", "Stew"],
        )
        self.assertEqual(self._finder(ingredients="egg")["count"], 4)

    def test_finder_limits_per_100_grams(self):
        # 300 kcal a serving for 4 in 600 g: 200 kcal per 100 g.
        stew = self._recipe_with("Stew", ["Egg", "Beef"])
        Recipe.objects.filter(pk=stew.pk).update(servings=4)
        self._finder_panel(stew, kcal=300, protein=10)
        Nutrition.objects.filter(recipe=stew).update(weight_g=600)
        # A dense partial panel is judged as it stands, not as a bound.
        fudge = self._recipe_with("Fudge", ["Egg", "Sugar"])
        self._finder_panel(fudge, kcal=800, protein=4, used=1, total=2)
        Nutrition.objects.filter(recipe=fudge).update(weight_g=200)
        # No weight: no density to judge.
        light = self._recipe_with("Light", ["Egg"])
        self._finder_panel(light, kcal=50, protein=1)

        self.assertEqual(
            self._names(ingredients="egg", basis="per100g", kcal_max=300), ["Stew"]
        )
        self.assertEqual(
            self._names(ingredients="egg", basis="per100g", kcal_min=300), ["Fudge"]
        )
        response = self.client.get(
            "/recipes/", query_params={"basis": "per100g", "protein_min": 5}
        )
        # The list keeps what it can't judge (no weight), flagged and last.
        items = response.json()["items"]
        self.assertEqual(items[0]["name"], "Stew")
        self.assertNotIn("Fudge", [i["name"] for i in items])
        self.assertTrue(all("unknown" in i["nutrition_flags"] for i in items[1:]))

    def test_finder_ranks_by_fewest_to_buy(self):
        self._recipe_with(
            "Wellington", ["Egg", "Oil", "Beef", "Mushroom"], nutrition=True
        )
        self._recipe_with("Soup", ["Egg", "Oil", "Broth"])
        self._recipe_with("Omelette", ["Egg"])
        self._recipe_with("Fried Bread", ["Oil", "Bread"])
        payload = self._finder(ingredients="egg, oil")
        self.assertEqual(
            [i["recipe"]["name"] for i in payload["items"]],
            ["Omelette", "Soup", "Fried Bread", "Wellington"],
        )
        self.assertEqual(payload["count"], 4)

    def test_finder_ranks_only_the_named_slugs_in_full_order(self):
        for name, lines in (
            ("Wellington", ["Egg", "Oil", "Beef", "Mushroom"]),
            ("Soup", ["Egg", "Oil", "Broth"]),
            ("Omelette", ["Egg"]),
            ("Fried Bread", ["Oil", "Bread"]),
        ):
            recipe = self._recipe_with(name, lines)
            recipe.slug = name.lower().replace(" ", "-")
            recipe.save()
        payload = self._finder(ingredients="egg, oil", slugs="wellington, soup")
        self.assertEqual(
            [i["recipe"]["name"] for i in payload["items"]], ["Soup", "Wellington"]
        )

    def test_finder_most_mode_ranks_by_pantry_ingredients_used(self):
        self._recipe_with(
            "Wellington", ["Egg", "Oil", "Beef", "Mushroom"], nutrition=True
        )
        self._recipe_with("Soup", ["Egg", "Oil", "Broth"])
        self._recipe_with("Omelette", ["Egg"])
        payload = self._finder(ingredients="egg, oil", mode="most")
        self.assertEqual(
            [i["recipe"]["name"] for i in payload["items"]],
            ["Soup", "Wellington", "Omelette"],
        )
        self.assertEqual(payload["count"], 3)

    def test_finder_most_mode_keeps_recipes_missing_a_pantry_ingredient(self):
        self._recipe_with("Omelette", ["Egg"])
        payload = self._finder(ingredients="egg, dragonfruit", mode="most")
        self.assertEqual(
            [i["recipe"]["name"] for i in payload["items"]], ["Omelette"]
        )
        self.assertEqual(payload["unmatched"], ["dragonfruit"])

    def test_finder_counts_overlapping_pantry_terms(self):
        # One line can satisfy a broad and a narrow pantry term at once.
        self._recipe_with("Roast Breast", ["Chicken breast", "Salt"])
        payload = self._finder(ingredients="chicken, chicken breast", mode="most")
        self.assertEqual(
            payload["items"][0]["matched"], ["chicken", "chicken breast"]
        )
        self.assertEqual(payload["unmatched"], [])

    def test_finder_rejects_unknown_mode(self):
        response = self.client.get(
            "/recipes/finder", query_params={"ingredients": "egg", "mode": "all"}
        )
        self.assertEqual(response.status_code, 422)

    def test_finder_returns_nothing_for_unknown_ingredient(self):
        response = self.client.get(
            "/recipes/finder", query_params={"ingredients": "dragonfruit"}
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["count"], 0)
        self.assertEqual(payload["unmatched"], ["dragonfruit"])

    def test_ingredient_suggestions_only_include_used_ingredients(self):
        Ingredient.objects.create(name="Flour, unused", category="baking")
        response = self.client.get(
            "/ingredients/suggestions", query_params={"q": "flour"}
        )
        self.assertEqual(response.status_code, 200)
        names = [item["name"] for item in response.json()]
        self.assertEqual(names, ["Flour"])

    def test_popular_ingredients_are_used_ones_most_used_first(self):
        Ingredient.objects.create(name="Unused flour", category="baking")
        names = [item["name"] for item in self.client.get("/ingredients/popular").json()]
        self.assertNotIn("Unused flour", names)
        self.assertTrue(names)
        top = names[0]
        second = Recipe.objects.create(name="Second", slug="second")
        for name in names[1:]:
            RecipeIngredient.objects.create(
                recipe=second, ingredient=Ingredient.objects.get(name=name)
            )
        names = [item["name"] for item in self.client.get("/ingredients/popular").json()]
        self.assertNotEqual(names[0], top)
        self.assertEqual(names[-1], top)
        one = self.client.get("/ingredients/popular", query_params={"limit": 1}).json()
        self.assertEqual(len(one), 1)

    def _suggest(self, q):
        response = self.client.get(
            "/ingredients/suggestions", query_params={"q": q}
        )
        self.assertEqual(response.status_code, 200)
        return [item["name"] for item in response.json()]

    def _use(self, name):
        ingredient = Ingredient.objects.create(name=name, category="vegetables")
        RecipeIngredient.objects.create(
            recipe=self.recipe,
            ingredient=ingredient,
            quantity_text="1 cup",
            position=3,
        )
        return ingredient

    def test_suggestions_correct_a_misspelt_word(self):
        self._use("Broccoli, raw")
        Ingredient.objects.create(name="Broccolini", category="vegetables")
        self.assertEqual(self._suggest("  BROCOLI "), ["Broccoli, raw"])

    def test_suggestions_keep_exact_matches_unchanged(self):
        self.assertEqual(self._suggest("flour"), ["Flour"])
        self.assertEqual(self._suggest("flo"), ["Flour"])

    def test_suggestions_correct_only_the_misspelt_word(self):
        self._use("Flour, sugar blend")
        self.assertEqual(self._suggest("flour suger"), ["Flour, sugar blend"])

    def test_suggestions_return_nothing_for_nonsense(self):
        self.assertEqual(self._suggest("qwerty"), [])

    def test_suggestions_do_not_correct_short_words(self):
        self.assertEqual(self._suggest("flr"), [])

    def test_suggestions_return_nothing_when_no_word_changes(self):
        self.assertEqual(self._suggest("sugar flour"), [])

    def test_filter_recipes(self):
        response = self.client.get("/recipes/", query_params={"q": "cake"})
        self.assertEqual(response.json()["count"], 1)

        response = self.client.get("/recipes/", query_params={"q": "nothing"})
        self.assertEqual(response.json()["count"], 0)

    def test_filter_recipes_by_nutrition(self):
        lean = Recipe.objects.create(name="Lean Salad", servings=1)
        Nutrition.objects.create(
            recipe=lean,
            kcal=180,
            protein_g=22,
            carbs_g=10,
            fat_g=5,
            fiber_g=3,
        )
        Recipe.objects.create(name="Unrated Soup", servings=1)

        response = self.client.get(
            "/recipes/", query_params={"kcal_max": 300, "protein_min": 20}
        )
        names = [item["name"] for item in response.json()["items"]]
        self.assertEqual(names, ["Lean Salad", "Unrated Soup"])

        # Recipes without a panel stay visible, last, flagged unknown.
        response = self.client.get(
            "/recipes/", query_params={"kcal_max": 5000, "protein_min": 0}
        )
        names = [item["name"] for item in response.json()["items"]]
        self.assertEqual(names, ["Lean Salad", "Test Cake", "Unrated Soup"])

    def test_filter_recipes_by_nutrition_boundaries(self):
        response = self.client.get(
            "/recipes/",
            query_params={
                "kcal_min": 250,
                "kcal_max": 250,
                "protein_min": 3,
                "protein_max": 3,
            },
        )
        self.assertEqual(response.json()["count"], 1)
        self.assertEqual(response.json()["items"][0]["name"], "Test Cake")

        response = self.client.get("/recipes/", query_params={"kcal_max": 100})
        self.assertEqual(response.json()["count"], 0)

        response = self.client.get("/recipes/", query_params={"protein_min": 50})
        self.assertEqual(response.json()["count"], 0)

    def _panel(
        self, name, kcal, protein, used, total, method="computed", servings=1
    ):
        recipe = Recipe.objects.create(name=name, servings=servings)
        Nutrition.objects.create(
            recipe=recipe,
            kcal=kcal,
            protein_g=protein,
            carbs_g=0,
            fat_g=0,
            method=method,
            lines_used=used,
            lines_total=total,
        )
        return recipe

    def test_nutrition_filter_keeps_uncertain_recipes_flagged(self):
        self._panel("Bean Wrap", 149, 8, used=8, total=11)
        self._panel("Big Stew", 500, 30, used=5, total=10)
        self._panel("Lentil Soup", 320, 18, used=6, total=6)
        Recipe.objects.create(name="Pickled Beets", servings=4)
        items = self.client.get(
            "/recipes/", query_params={"kcal_max": 400}
        ).json()["items"]
        self.assertEqual(
            [(i["name"], i["nutrition_tier"], i["nutrition_flags"]) for i in items],
            [
                ("Lentil Soup", "full", []),
                ("Test Cake", "full", []),
                ("Bean Wrap", "lower_bound", ["kcal-may-exceed"]),
                ("Pickled Beets", "unknown", ["unknown"]),
            ],
        )

    def test_nutrition_filter_keeps_recipes_without_servings_flagged(self):
        # With no serving count the panel holds the whole recipe, so neither
        # limit can be judged per serving: a whole cake is not one serving.
        self._panel("Whole Cake", 3200, 40, used=6, total=6, servings=None)
        self._panel("Tiny Dip", 90, 1, used=3, total=3, servings=None)
        self._panel("Printed Soup", 3000, 12, used=0, total=0, method="source",
                    servings=None)
        for params in ({"kcal_max": 400}, {"kcal_min": 200}):
            items = self.client.get("/recipes/", query_params=params).json()["items"]
            flags = {i["name"]: i["nutrition_flags"] for i in items}
            self.assertEqual(flags["Whole Cake"], ["per-serving-unknown"])
            self.assertEqual(flags["Tiny Dip"], ["per-serving-unknown"])
            self.assertEqual(list(flags)[-2:], ["Tiny Dip", "Whole Cake"])
        items = self.client.get(
            "/recipes/", query_params={"kcal_max": 400}
        ).json()["items"]
        self.assertNotIn("Printed Soup", [i["name"] for i in items])

    def test_nutrition_min_filter_on_lower_bound(self):
        self._panel("Chili", 400, 30, used=7, total=9)
        self._panel("Wrap", 300, 12, used=7, total=9)
        self._panel("Salad", 180, 10, used=4, total=4)
        items = self.client.get(
            "/recipes/", query_params={"protein_min": 25}
        ).json()["items"]
        self.assertEqual(
            [(i["name"], i["nutrition_flags"]) for i in items],
            [("Chili", []), ("Wrap", ["protein-may-fall-short"])],
        )

    def test_nutrition_filter_boundaries_on_lower_bound(self):
        self._panel("At Max", 400, 25, used=1, total=2)
        items = self.client.get(
            "/recipes/", query_params={"kcal_max": 400, "protein_min": 25}
        ).json()["items"]
        self.assertEqual(
            [(i["name"], i["nutrition_flags"]) for i in items],
            [("At Max", ["kcal-may-exceed"])],
        )

    def test_nutrition_flags_accumulate(self):
        self._panel("Wrap", 300, 12, used=7, total=9)
        items = self.client.get(
            "/recipes/",
            query_params={"kcal_min": 350, "kcal_max": 600, "protein_min": 25},
        ).json()["items"]
        self.assertEqual(
            [(i["name"], i["nutrition_flags"]) for i in items],
            [
                (
                    "Wrap",
                    [
                        "kcal-may-exceed",
                        "kcal-may-fall-short",
                        "protein-may-fall-short",
                    ],
                )
            ],
        )

    def test_source_panel_counts_as_full(self):
        self._panel("Printed", 200, 10, used=1, total=5, method="source")
        items = self.client.get(
            "/recipes/", query_params={"kcal_max": 400}
        ).json()["items"]
        printed = next(i for i in items if i["name"] == "Printed")
        self.assertEqual(
            (printed["nutrition_tier"], printed["nutrition_flags"]), ("full", [])
        )

    def test_unfiltered_list_is_alphabetical_without_flags(self):
        self._panel("Apple Wrap", 149, 8, used=1, total=2)
        Recipe.objects.create(name="Beets", servings=1)
        items = self.client.get("/recipes/").json()["items"]
        self.assertEqual(
            [(i["name"], i["nutrition_tier"], i["nutrition_flags"]) for i in items],
            [
                ("Apple Wrap", "lower_bound", []),
                ("Beets", "unknown", []),
                ("Test Cake", "full", []),
            ],
        )

    def test_filtered_pagination_continues_tier_order(self):
        for n in range(20):
            self._panel(f"Z Full {n:02}", 100, 5, used=1, total=1)
        self._panel("A Partial", 100, 5, used=1, total=2)
        page2 = self.client.get(
            "/recipes/", query_params={"kcal_max": 400, "page": 2}
        ).json()["items"]
        self.assertEqual([i["name"] for i in page2], ["Z Full 19", "A Partial"])

    def test_recipe_detail_reports_tier(self):
        payload = self.client.get(f"/recipes/{self.recipe.id}").json()
        self.assertEqual(
            (payload["nutrition_tier"], payload["nutrition_flags"]), ("full", [])
        )

    def test_recipe_detail(self):
        response = self.client.get(f"/recipes/{self.recipe.id}")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["name"], "Test Cake")
        self.assertEqual(len(payload["ingredients"]), 2)
        flour = payload["ingredients"][0]
        self.assertEqual(flour["ingredient"]["name"], "Flour")
        self.assertEqual(flour["grams"], 250.0)
        self.assertEqual(flour["grams_method"], "measure")
        self.assertEqual(flour["grams_detail"], "1 cup = 125 g")
        self.assertEqual(flour["grams_confidence"], 0.9)
        # A line that could not be converted stays explicit rather than zero.
        self.assertIsNone(payload["ingredients"][1]["grams"])
        self.assertEqual(payload["nutrition"]["kcal"], 250)

    def test_recipe_detail_missing(self):
        response = self.client.get("/recipes/999999")
        self.assertEqual(response.status_code, 404)

    def test_recipe_detail_by_slug(self):
        response = self.client.get("/recipes/slug/test-cake")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["name"], "Test Cake")

    def test_stats(self):
        response = self.client.get("/stats")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["recipes"], 1)
        self.assertEqual(payload["ingredients"], 2)
        self.assertEqual(payload["ingredients_total"], 2)
        self.assertEqual(payload["collections"], 1)
        self.assertEqual(payload["categories"], [{"category": "dessert", "count": 1}])

    def test_list_ingredients(self):
        response = self.client.get("/ingredients/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 2)

    def test_list_ingredients_excludes_unused_by_default(self):
        Ingredient.objects.create(name="Unused flour", category="baking")

        response = self.client.get("/ingredients/")
        names = [item["name"] for item in response.json()["items"]]
        self.assertEqual(response.json()["count"], 2)
        self.assertNotIn("Unused flour", names)

        response = self.client.get(
            "/ingredients/", query_params={"include_unused": "true"}
        )
        self.assertEqual(response.json()["count"], 3)

    def test_ingredient_detail(self):
        response = self.client.get(f"/ingredients/{self.flour.id}")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["name"], "Flour")
        self.assertEqual(payload["aliases"], ["all-purpose flour"])


class WordingTests(TestCase):
    def test_display_name_keeps_the_recipes_words_after_the_amount(self):
        from .wording import display_name

        cases = {
            "2 large eggs, beaten": "eggs, beaten",
            "3/4 cup ketchup": "ketchup",
            "4 chicken cutlets (about 1 pound total)": "chicken cutlets (about 1 pound total)",
            "salt and pepper to taste": "salt and pepper to taste",
            "Cooked diced chicken,": "Cooked diced chicken",
            "2 (12 fluid ounce) bottles beer": "beer",
            "1 (8 ounce) box manicotti pasta": "manicotti pasta",
            "1 stick butter": "butter",
            "": "Egg, whole",
        }
        for raw, expected in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(display_name(raw, "Egg, whole"), expected)

    def test_api_and_finder_use_the_recipes_words(self):
        spice = Ingredient.objects.create(name="Spices, chili powder")
        egg = Ingredient.objects.create(name="Egg, whole, raw")
        catsup = Ingredient.objects.create(name="Catsup")
        recipe = Recipe.objects.create(slug="chili", name="Chili", servings=1)
        for position, (ingredient, raw) in enumerate(
            ((egg, "2 eggs"), (spice, "1 tbsp chili powder"), (catsup, "1/4 cup ketchup")), 1
        ):
            RecipeIngredient.objects.create(
                recipe=recipe, ingredient=ingredient, quantity_text="1",
                raw_text=raw, position=position,
            )
        client = TestClient(api)
        lines = client.get("/recipes/slug/chili").json()["ingredients"]
        self.assertEqual(
            [line["display_name"] for line in lines], ["eggs", "chili powder", "ketchup"]
        )
        # "chili powder" still finds its food; "ketchup" does not find
        # "Catsup", so the to-buy line keeps the name that does.
        hit = client.get("/recipes/finder", query_params={"ingredients": "egg"}).json()
        self.assertEqual(hit["items"][0]["missing"], ["chili powder", "Catsup"])


class ApiCacheTests(TestCase):
    def setUp(self):
        from django.core.cache import cache

        cache.clear()
        self.client = TestClient(api)
        Recipe.objects.create(slug="a", name="A", category="soup")

    def _recipes(self):
        return self.client.get("/stats").json()["recipes"]

    def test_stats_are_cached_until_a_write(self):
        from io import StringIO

        from django.core.management import call_command

        self.assertEqual(self._recipes(), 1)
        # A bulk write sends no signal: the cached answer stands...
        Recipe.objects.bulk_create([Recipe(slug="b", name="B")])
        self.assertEqual(self._recipes(), 1)
        # ...until a data-writing command finishes,
        call_command("assign_cuisines", stdout=StringIO())
        self.assertEqual(self._recipes(), 2)
        # or a save in this process.
        Recipe.objects.create(slug="c", name="C")
        self.assertEqual(self._recipes(), 3)

    def test_popular_list_is_cached_and_cut_to_the_limit(self):
        recipe = Recipe.objects.get()
        for position, name in enumerate(("Salt", "Egg", "Milk"), 1):
            RecipeIngredient.objects.create(
                recipe=recipe, ingredient=Ingredient.objects.create(name=name),
                quantity_text="1", position=position,
            )
        response = self.client.get("/ingredients/popular", query_params={"limit": 2})
        self.assertEqual(len(response.json()), 2)
        self.assertIn("max-age=300", response.headers["Cache-Control"])
        response = self.client.get("/ingredients/popular")
        self.assertEqual(len(response.json()), 3)
