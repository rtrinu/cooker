from io import StringIO

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from ninja.testing import TestClient

from .api import api
from .completeness import is_incomplete, missing_ingredients
from .models import Ingredient, Recipe, RecipeIngredient

HOT_CHICKEN = (
    "Arrange chicken pieces in a large bowl.\n"
    "Whisk buttermilk, hot sauce, and egg together. Pour over chicken.\n"
    "Mix flour and salt together in a shallow dish."
)


class MissingIngredientsTests(SimpleTestCase):
    def test_foods_only_the_directions_use_are_missing(self):
        self.assertEqual(
            missing_ingredients(["1 whole chicken, cut into 8 pieces"], HOT_CHICKEN),
            ["eggs", "flour", "buttermilk", "hot sauce"],
        )

    def test_a_listed_relative_accounts_for_a_food(self):
        for line, step in (
            ("1 cup half-and-half", "Pour in the milk."),
            ("8 ounces penne", "Boil the pasta."),
            ("1 cup shredded Cheddar", "Sprinkle with cheese."),
            ("1 (18 ounce) package cake mix", "Fold in the flour mixture."),
            ("3 shallots", "Cook the onions until soft."),
        ):
            with self.subTest(line=line):
                self.assertEqual(missing_ingredients([line], step), [])

    def test_words_that_are_not_ingredients_are_ignored(self):
        for step in (
            "Butter a 9-inch baking dish.",
            "Butter and flour two 8-inch cake pans.",
            "Grease the pan with butter and dust the work surface with flour.",
            "Serve with rice or over pasta.",
            "Roll the dough into walnut-sized balls.",
            "Fill the crust with dried beans and bake.",
            "Sprinkle with cheese if desired.\nCook's Note: Use almonds for pecans.",
        ):
            with self.subTest(step=step):
                found = missing_ingredients(["2 turnips"], step)
                self.assertEqual(found, ["cheese"] if "cheese" in step else [])

    def test_a_food_the_recipe_makes_is_not_missing(self):
        lines = ["2 cups masa harina"]
        step = "Flip the tortilla."
        self.assertEqual(missing_ingredients(lines, step, "Corn Tortillas"), [])
        self.assertEqual(missing_ingredients(lines, step, "Tacos"), ["tortillas"])

    def test_nothing_to_compare_means_nothing_missing(self):
        self.assertEqual(missing_ingredients([], HOT_CHICKEN), [])
        self.assertEqual(missing_ingredients(["1 whole chicken"], ""), [])

    def test_incomplete_needs_more_than_a_stray_mention(self):
        self.assertFalse(is_incomplete(1, []))
        self.assertFalse(is_incomplete(6, ["lemon"]))
        self.assertFalse(is_incomplete(9, ["lemon", "honey"]))
        self.assertTrue(is_incomplete(1, ["eggs"]))
        self.assertTrue(is_incomplete(3, ["eggs", "lemon"]))
        self.assertTrue(is_incomplete(12, ["cream cheese", "sugar", "vanilla"]))


class IncompleteRecipeTests(TestCase):
    def setUp(self):
        self.client = TestClient(api)

    def recipe(self, name, directions, *lines):
        recipe = Recipe.objects.create(
            name=name, slug=name.lower().replace(" ", "-"), directions=directions
        )
        for position, line in enumerate(lines, start=1):
            ingredient, _ = Ingredient.objects.get_or_create(name=line)
            RecipeIngredient.objects.create(
                recipe=recipe, ingredient=ingredient, raw_text=line, position=position
            )
        return recipe

    def test_incomplete_recipe_claims_no_diet_but_keeps_warnings(self):
        recipe = self.recipe(
            "Frosted Cake", "Beat eggs, milk and flour. Fold in bacon.", "cooking spray"
        )
        call_command("compute_diet", stdout=StringIO())
        recipe.refresh_from_db()
        self.assertTrue(recipe.ingredients_incomplete)
        self.assertEqual(recipe.diet, [])
        self.assertEqual(recipe.diet_contains, ["pork"])

    def test_one_missing_food_only_removes_the_tags_it_blocks(self):
        recipe = self.recipe(
            "Salad", "Toss everything. Add the walnuts.", "lettuce", "cucumber", "radish"
        )
        call_command("compute_diet", stdout=StringIO())
        recipe.refresh_from_db()
        self.assertFalse(recipe.ingredients_incomplete)
        self.assertEqual(recipe.missing_ingredients, ["nuts"])
        self.assertEqual(
            recipe.diet,
            ["vegetarian", "vegan", "pescatarian", "dairy-free", "gluten-free", "halal"],
        )

    def test_finder_lists_incomplete_recipes_last(self):
        self.recipe("A Hot Chicken", HOT_CHICKEN, "chicken")
        self.recipe("Roast Chicken", "Roast the chicken.", "chicken", "thyme", "salt")
        call_command("compute_diet", stdout=StringIO())
        for mode in ("any", "most"):
            with self.subTest(mode=mode):
                body = self.client.get(
                    f"/recipes/finder?ingredients=chicken&mode={mode}"
                ).json()
                self.assertEqual(
                    [item["recipe"]["name"] for item in body["items"]],
                    ["Roast Chicken", "A Hot Chicken"],
                )
                self.assertTrue(body["items"][1]["recipe"]["ingredients_incomplete"])
