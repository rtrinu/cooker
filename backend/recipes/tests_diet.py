import csv
import json
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from ninja.testing import TestClient

from .api import api
from .diet import classify
from .models import DIET_FIELDS, Ingredient, Recipe, RecipeIngredient


def tags(*lines):
    return classify(lines).tags


def contains(*lines):
    return classify(lines).contains


class ClassifyTests(SimpleTestCase):
    def test_plain_vegetable_recipe_gets_every_tag(self):
        self.assertEqual(
            tags("2 potatoes", "1 tablespoon olive oil", "salt to taste"),
            ["vegetarian", "vegan", "pescatarian", "dairy-free", "gluten-free", "nut-free", "halal"],
        )

    def test_pescatarian_allows_fish_and_seafood_but_not_other_meat(self):
        for line in ("1 lb salmon fillets", "8 oz shrimp", "2 tbsp fish sauce", "1 tsp Worcestershire sauce"):
            with self.subTest(line=line):
                self.assertIn("pescatarian", tags(line))
                self.assertNotIn("vegetarian", tags(line))
        for line in ("1 lb chicken thighs", "2 cups beef broth", "1 envelope gelatin"):
            with self.subTest(line=line):
                self.assertNotIn("pescatarian", tags(line))
        self.assertNotIn("pescatarian", tags("1 lb cod", "4 slices bacon"))
        self.assertIn("pescatarian", tags("1 cup vegetarian chicken-style strips"))
        self.assertIn("vegetarian", tags("1 (9 ounce) package oyster crackers"))
        self.assertEqual(contains("2 cups oyster crackers"), [])

    def test_halal_is_blocked_by_pork_alcohol_and_gelatin_only(self):
        for line in (
            "4 slices bacon",
            "1 tablespoon lard",
            "1/2 cup dry white wine",
            "2 tablespoons rum",
            "1 (3 ounce) package gelatin",
            "2 cups miniature marshmallows",
        ):
            with self.subTest(line=line):
                self.assertNotIn("halal", tags(line))
        # Meat, shellfish, vinegar, extracts and halal gelatin don't block it:
        # the recipe page tells the cook to use halal meat.
        for line in (
            "1 pound chicken thighs",
            "1 pound shrimp",
            "2 tablespoons red wine vinegar",
            "1 teaspoon vanilla extract",
            "1 tablespoon halal gelatin",
            "1 pound turkey bacon",
            "1 blood orange",
        ):
            with self.subTest(line=line):
                self.assertIn("halal", tags(line))

    def test_empty_recipe_gets_no_tags(self):
        self.assertEqual(tags(), [])

    def test_meat_and_fish_block_vegetarian_and_vegan(self):
        for line in (
            "1 pound pork belly",
            "1 (5 ounce) can tuna, drained",
            "2 cups chicken broth",
            "1 tablespoon Worcestershire sauce",
            "1 (3 ounce) package gelatin",
            "4 slices bacon",
            "1 pound ground beef",
        ):
            with self.subTest(line=line):
                self.assertNotIn("vegetarian", tags(line))
                self.assertNotIn("vegan", tags(line))

    def test_meatless_and_vegetable_variants_stay_vegetarian(self):
        self.assertIn("vegetarian", tags("1 package vegetarian sausage"))
        self.assertIn("vegan", tags("2 cups vegetable broth", "1 eggplant"))
        self.assertIn("vegan", tags("1 cup hummus", "1 hamburger bun"))

    def test_dairy_eggs_and_honey_block_vegan_only_where_they_should(self):
        self.assertEqual(
            tags("2 eggs", "1 tablespoon honey"),
            ["vegetarian", "pescatarian", "dairy-free", "gluten-free", "nut-free", "halal"],
        )
        cheese = tags("1 cup shredded Cheddar cheese")
        self.assertIn("vegetarian", cheese)
        self.assertNotIn("vegan", cheese)
        self.assertNotIn("dairy-free", cheese)

    def test_plant_milks_and_nut_butters_are_not_dairy(self):
        result = tags("1 cup coconut milk", "2 tablespoons peanut butter")
        self.assertIn("dairy-free", result)
        self.assertIn("vegan", result)
        self.assertNotIn("nut-free", result)
        self.assertIn("dairy-free", tags("1 teaspoon cream of tartar"))

    def test_gluten_sources_block_gluten_free(self):
        for line in (
            "2 cups all-purpose flour",
            "1 (16 ounce) package penne pasta",
            "2 tablespoons soy sauce",
            "1/2 cup beer",
            "1 cup panko bread crumbs",
            "4 flour tortillas",
            "1 cup rolled oats",
            "1 (10.75 ounce) can condensed cream of mushroom soup",
        ):
            with self.subTest(line=line):
                self.assertNotIn("gluten-free", tags(line))

    def test_gluten_free_variants_stay_gluten_free(self):
        for line in (
            "2 tablespoons gluten-free soy sauce",
            "1 cup almond flour",
            "4 corn tortillas",
            "8 ounces rice noodles",
            "1 teaspoon buckwheat",
        ):
            with self.subTest(line=line):
                self.assertIn("gluten-free", tags(line))

    def test_nuts_block_nut_free_but_nutmeg_and_coconut_do_not(self):
        self.assertNotIn("nut-free", tags("1/2 cup chopped pecans"))
        self.assertNotIn("nut-free", tags("1 cup mixed nuts"))
        self.assertIn("nut-free", tags("1/4 teaspoon ground nutmeg", "1 cup coconut"))
        self.assertIn("nut-free", tags("1 butternut squash", "2 doughnuts"))

    def test_contains_warnings_name_what_was_found(self):
        self.assertEqual(
            contains("4 slices bacon", "1 cup dry white wine", "1 pound shrimp"),
            ["pork", "alcohol", "shellfish"],
        )

    def test_pork_sausages_unless_the_line_names_another_meat(self):
        for line in ("21 ounces bulk Italian sausage", "1 pound breakfast sausage", "2 bratwursts"):
            self.assertEqual(contains(line), ["pork"], line)
        for line in ("1 pound turkey Italian sausage", "1 pound beef kielbasa",
                     "1 package chicken andouille sausage", "1 pound chicken sausage"):
            self.assertEqual(contains(line), [], line)

    def test_contains_ignores_vinegars_extracts_and_oyster_mushrooms(self):
        self.assertEqual(
            contains(
                "2 tablespoons red wine vinegar",
                "1 teaspoon vanilla extract",
                "1 cup oyster mushrooms",
                "1 tablespoon apple cider vinegar",
                "2 tablespoons fresh ginger",
                "1 hamburger bun",
            ),
            [],
        )
        self.assertEqual(contains("2 tablespoons oyster sauce"), ["shellfish"])
        self.assertEqual(contains("1 pound turkey bacon"), [])


class DietStorageTests(TestCase):
    def setUp(self):
        self.client = TestClient(api)

    def recipe(self, name, *lines):
        recipe = Recipe.objects.create(name=name, slug=name.lower().replace(" ", "-"))
        for position, line in enumerate(lines, start=1):
            ingredient, _ = Ingredient.objects.get_or_create(name=line.split()[-1])
            RecipeIngredient.objects.create(
                recipe=recipe,
                ingredient=ingredient,
                quantity_text="",
                raw_text=line,
                position=position,
            )
        return recipe

    def test_compute_diet_backfills_tags_and_contains(self):
        salad = self.recipe("Bean Salad", "1 can black beans", "1 lime")
        carbonara = self.recipe("Carbonara", "8 ounces spaghetti", "4 slices bacon")
        output = StringIO()

        call_command("compute_diet", stdout=output)

        salad.refresh_from_db()
        carbonara.refresh_from_db()
        self.assertEqual(salad.diet, list(DIET_FIELDS))
        self.assertEqual(salad.diet_contains, [])
        self.assertEqual(carbonara.diet, ["dairy-free", "nut-free"])
        self.assertEqual(carbonara.diet_contains, ["pork"])
        self.assertIn("recipes=2", output.getvalue())

    def test_spirits_only_the_method_names_block_halal(self):
        # Gold Rush lost its bourbon line on import; the method still pours it.
        cocktail = self.recipe("Gold Rush", "1/4 cup honey", "2 tablespoons water")
        cocktail.directions = "Add bourbon, honey syrup and lemon juice. Shake."
        cocktail.save()
        bread = self.recipe("Focaccia", "4 cups flour", "1 packet yeast")
        bread.directions = "The top of the bowl should look like a foamy beer."
        bread.save()
        eggs = self.recipe("Scotch Eggs", "4 eggs", "1 pound ground beef")
        eggs.directions = "Make the scotch eggs."
        eggs.save()

        call_command("compute_diet", stdout=StringIO())

        for recipe in (cocktail, bread, eggs):
            recipe.refresh_from_db()
        self.assertFalse(cocktail.is_halal)
        self.assertEqual(cocktail.diet_contains, ["alcohol"])
        self.assertTrue(bread.is_halal)
        self.assertTrue(eggs.is_halal)

    def test_compute_diet_dry_run_writes_nothing(self):
        salad = self.recipe("Bean Salad", "1 can black beans")

        call_command("compute_diet", "--dry-run", stdout=StringIO())

        salad.refresh_from_db()
        self.assertEqual(salad.diet, [])

    def test_api_exposes_and_filters_by_diet(self):
        self.recipe("Bean Salad", "1 can black beans", "1 lime")
        self.recipe("Cheese Toast", "1 slice bread", "1 slice cheddar cheese")
        self.recipe("Carbonara", "8 ounces spaghetti", "4 slices bacon")
        call_command("compute_diet", stdout=StringIO())

        response = self.client.get("/recipes/?diet=vegetarian")
        names = sorted(item["name"] for item in response.json()["items"])
        self.assertEqual(names, ["Bean Salad", "Cheese Toast"])

        response = self.client.get("/recipes/?diet=vegetarian,gluten-free")
        items = response.json()["items"]
        self.assertEqual([item["name"] for item in items], ["Bean Salad"])
        self.assertEqual(items[0]["diet"], list(DIET_FIELDS))
        self.assertEqual(items[0]["diet_contains"], [])

        response = self.client.get("/recipes/?diet=halal")
        names = sorted(item["name"] for item in response.json()["items"])
        self.assertEqual(names, ["Bean Salad", "Cheese Toast"])

        response = self.client.get("/recipes/?diet=kosher")
        self.assertEqual(response.status_code, 400)

    def test_kaggle_import_sets_diet(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "recipes_extended.csv"
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(
                ["recipe_title", "category", "subcategory", "description",
                 "ingredients_raw", "directions_raw"]
            )
            writer.writerow(
                ["Pork Belly Bites", "Air Fryer", "Air Fryer", "",
                 json.dumps(["1 pound pork belly", "2 tablespoons soy sauce"]),
                 json.dumps(["Air fry."])]
            )

        call_command("import_kaggle64k", str(path), stdout=StringIO())

        recipe = Recipe.objects.get()
        self.assertEqual(recipe.diet, ["dairy-free", "nut-free"])
        self.assertEqual(recipe.diet_contains, ["pork"])


class AllergenTests(SimpleTestCase):
    def detect(self, *lines):
        from .allergens import detect

        return detect(lines)

    def test_each_major_allergen_is_named(self):
        cases = {
            "2 stalks celery": "celery",
            "2 cups all-purpose flour": "gluten",
            "1 pound shrimp": "crustaceans",
            "3 large eggs": "eggs",
            "2 tablespoons fish sauce": "fish",
            "1 cup lupini beans": "lupin",
            "1 cup whole milk": "milk",
            "1/4 cup oyster sauce": "molluscs",
            "1 tablespoon Dijon mustard": "mustard",
            "1/2 cup peanut butter": "peanuts",
            "2 tablespoons tahini": "sesame",
            "1 block firm tofu": "soya",
            "1 cup dry white wine": "sulphites",
            "1 cup chopped walnuts": "tree-nuts",
        }
        for line, code in cases.items():
            self.assertEqual(self.detect(line), [code], line)

    def test_look_alikes_are_not_allergens(self):
        for line in (
            "1 cup coconut milk", "1 teaspoon ground nutmeg", "1 butternut squash",
            "1 cup almond milk", "1 eggplant", "8 oyster mushrooms",
            "2 tablespoons soybean oil", "1 cup portobello mushrooms",
            "2 tablespoons red wine vinegar", "1 piece dashi kombu (dried kelp)",
        ):
            found = self.detect(line)
            # Almond milk is tree nuts, and wine vinegar still carries sulphites.
            expected = {"1 cup almond milk": ["tree-nuts"],
                        "2 tablespoons red wine vinegar": ["sulphites"]}.get(line, [])
            self.assertEqual(found, expected, line)

    def test_peanuts_are_not_tree_nuts(self):
        self.assertEqual(self.detect("1 cup roasted peanuts"), ["peanuts"])
        self.assertEqual(self.detect("1 cup mixed nuts"), ["tree-nuts"])


class AllergenStorageTests(TestCase):
    def test_compute_diet_stores_allergens_and_the_api_filters_by_them(self):
        def recipe(name, *lines):
            made = Recipe.objects.create(name=name, slug=name.lower().replace(" ", "-"))
            for position, line in enumerate(lines, start=1):
                ingredient, _ = Ingredient.objects.get_or_create(name=line.split()[-1])
                RecipeIngredient.objects.create(
                    recipe=made, ingredient=ingredient, raw_text=line, position=position
                )
            return made

        cake = recipe("Cake", "2 cups flour", "3 eggs", "1 cup milk")
        salad = recipe("Salad", "1 head lettuce", "1 tablespoon olive oil")
        call_command("compute_diet", stdout=StringIO())
        cake.refresh_from_db()
        self.assertEqual(cake.allergens, ["gluten", "eggs", "milk"])

        client = TestClient(api)
        names = [r["name"] for r in client.get("/recipes/", query_params={"free_from": "eggs"}).json()["items"]]
        self.assertEqual(names, [salad.name])
        detail = client.get(f"/recipes/{cake.pk}").json()
        self.assertEqual(detail["allergens"], ["gluten", "eggs", "milk"])
        self.assertEqual(
            client.get("/recipes/", query_params={"free_from": "chocolate"}).status_code, 400
        )

