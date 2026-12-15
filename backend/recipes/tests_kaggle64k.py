import csv
import json
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase

from .kaggle64k import LICENSE, SOURCE, merge_rows, parse_row
from .models import Recipe, RecipeIngredient

COLUMNS = (
    "recipe_title",
    "category",
    "subcategory",
    "description",
    "ingredients",
    "directions",
    "ingredients_raw",
    "directions_raw",
    "cuisine_list",
    "est_prep_time_min",
)


def row(**overrides):
    ingredients = overrides.pop(
        "ingredients",
        ["1 (16 ounce) package penne pasta", "2 cups tomato sauce", "salt to taste"],
    )
    directions = overrides.pop(
        "directions", ["Boil the pasta.", "Stir in the sauce and serve."]
    )
    data = {
        "recipe_title": "Easy Penne",
        "category": "Main Dishes",
        "subcategory": "Pasta",
        "description": "A quick pasta. Serves 4.",
        "ingredients": json.dumps(ingredients),
        "directions": json.dumps(directions),
        "ingredients_raw": json.dumps(ingredients),
        "directions_raw": json.dumps(directions),
        "cuisine_list": json.dumps(["korean", "greek", "italian"]),
        "est_prep_time_min": "23",
    }
    data.update(overrides)
    return data


class ParseRowTests(SimpleTestCase):
    def test_parses_text_fields_and_ignores_generated_annotations(self):
        parsed = parse_row(row())

        self.assertEqual(parsed.title, "Easy Penne")
        self.assertEqual(parsed.description, "A quick pasta. Serves 4.")
        self.assertEqual(parsed.servings, 4)
        self.assertEqual(
            parsed.directions, "Boil the pasta.\nStir in the sauce and serve."
        )
        self.assertEqual(
            [(item.quantity, item.name) for item in parsed.ingredients],
            [("1 package", "penne pasta"), ("2 cup", "tomato sauce"), ("", "salt")],
        )
        self.assertEqual(parsed.ingredients[0].raw, "1 (16 ounce) package penne pasta")
        self.assertEqual(parsed.category, "Main Dishes")
        self.assertEqual(parsed.tags, ["Main Dishes", "Pasta"])
        self.assertEqual(parsed.license, LICENSE)
        self.assertIn("not been verified", parsed.attribution)
        self.assertTrue(parsed.slug.startswith("k64-easy-penne"))
        self.assertNotIn("korean", parsed.tags)

    def test_unclosed_brackets_from_the_source_are_dropped(self):
        parsed = parse_row(
            row(ingredients=["1 (10-ounce can tomato soup", "1 ( fresh ginger, minced", "1 ½ cups ("])
        )

        self.assertEqual(
            [(item.quantity, item.name) for item in parsed.ingredients],
            [("1 can", "tomato soup"), ("1", "fresh ginger")],
        )
        self.assertEqual(parsed.ingredients[0].raw, "1 (10-ounce can tomato soup")

    def test_rejects_rows_without_title_ingredients_or_directions(self):
        self.assertIsNone(parse_row(row(recipe_title="  ")))
        self.assertIsNone(parse_row(row(ingredients=[])))
        self.assertIsNone(parse_row(row(directions=[])))
        self.assertIsNone(parse_row(row(ingredients_raw="not json")))

    def test_source_id_is_stable_and_ignores_category(self):
        first = parse_row(row())
        second = parse_row(row(category="Pasta Recipes"))

        self.assertEqual(first.source_id, second.source_id)
        self.assertNotEqual(
            first.source_id, parse_row(row(ingredients=["1 cup rice"])).source_id
        )

    def test_merge_folds_category_copies_and_keeps_every_category(self):
        merged = merge_rows(
            [
                row(),
                row(recipe_title="easy  penne", category="Pasta", subcategory="Penne"),
                row(ingredients=["1 cup rice"]),
            ]
        )

        self.assertEqual(len(merged), 2)
        self.assertEqual(merged[0][1], ["Main Dishes", "Pasta", "Penne"])
        self.assertEqual(parse_row(*merged[0]).tags, ["Main Dishes", "Pasta", "Penne"])


class ImportKaggle64kCommandTests(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)

    def csv(self, rows, name="recipes_extended.csv", columns=COLUMNS):
        path = self.directory / name
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(rows)
        return path

    def test_imports_merged_recipe_with_provenance(self):
        path = self.csv([row(), row(category="Quick Dinners")])
        output = StringIO()

        call_command("import_kaggle64k", str(path), stdout=output)

        recipe = Recipe.objects.get()
        self.assertEqual(recipe.source, SOURCE)
        self.assertEqual(recipe.collection, "kaggle-64k")
        self.assertEqual(recipe.license, LICENSE)
        self.assertEqual(recipe.description, "A quick pasta. Serves 4.")
        self.assertEqual(recipe.servings, 4)
        self.assertIsNone(recipe.prep_mins)
        self.assertEqual(recipe.cuisine, "")
        self.assertEqual(recipe.tags, ["Main Dishes", "Pasta", "Quick Dinners"])
        self.assertEqual(RecipeIngredient.objects.count(), 3)
        self.assertIn("rows=2 distinct recipes=1", output.getvalue())

    def test_reimport_updates_instead_of_duplicating(self):
        path = self.csv([row()])

        call_command("import_kaggle64k", str(path), stdout=StringIO())
        call_command("import_kaggle64k", str(path), stdout=StringIO())

        self.assertEqual(Recipe.objects.count(), 1)
        self.assertEqual(RecipeIngredient.objects.count(), 3)

    def test_directory_limit_dry_run_and_reset(self):
        self.csv([row(), row(recipe_title="Rice Bowl", ingredients=["1 cup rice"])])

        call_command("import_kaggle64k", str(self.directory), "--dry-run", stdout=StringIO())
        self.assertEqual(Recipe.objects.count(), 0)

        call_command("import_kaggle64k", str(self.directory), "--limit", "1", stdout=StringIO())
        self.assertEqual(Recipe.objects.count(), 1)

        call_command("import_kaggle64k", str(self.directory), "--reset", stdout=StringIO())
        self.assertEqual(Recipe.objects.count(), 2)

    def test_unknown_servings_output_is_capped(self):
        rows = [
            row(recipe_title=f"Dish {index}", description="", ingredients=[f"{index} eggs"])
            for index in range(25)
        ]
        output = StringIO()

        call_command("import_kaggle64k", str(self.csv(rows)), stdout=output)

        text = output.getvalue()
        self.assertEqual(text.count("NO SERVINGS:"), 20)
        self.assertIn("5 more recipes without servings", text)

    def test_missing_columns_and_wrong_files_are_errors(self):
        with self.assertRaisesMessage(CommandError, "missing column(s) ingredients_raw, directions_raw"):
            call_command(
                "import_kaggle64k",
                str(self.csv([row()], columns=COLUMNS[:6])),
                stdout=StringIO(),
            )
        other = self.directory / "notes.txt"
        other.write_text("x", encoding="utf-8")
        with self.assertRaisesMessage(CommandError, "not a CSV file"):
            call_command("import_kaggle64k", str(other), stdout=StringIO())


class CuisineForCategoriesTests(SimpleTestCase):
    def test_reads_the_cuisine_a_category_names(self):
        from .cuisines import cuisine_for_categories

        self.assertEqual(cuisine_for_categories(["Mexican Main Dishes"]), "mexican")
        self.assertEqual(
            cuisine_for_categories(["Air Fryer", "Chinese Pork Main Dishes"]),
            "east-asian",
        )
        self.assertEqual(cuisine_for_categories(["Pad Thai"]), "southeast-asian")

    def test_ignores_dishes_named_after_a_cuisine(self):
        from .cuisines import cuisine_for_categories

        for name in (
            "French Toast", "French Fries", "German Chocolate Cake",
            "Dutch Oven Recipes", "Mediterranean Diet", "Air Fryer",
        ):
            with self.subTest(name=name):
                self.assertEqual(cuisine_for_categories([name]), "")


class CuisineForTitleTests(SimpleTestCase):
    def test_guesses_from_a_dish_one_cuisine_owns(self):
        from .cuisines import cuisine_for_title

        for name, cuisine in (
            ("Chicken Tikka Masala", "south-asian"),
            ("Beef Tacos", "mexican"),
            ("Mushroom Risotto", "italian"),
            ("Easy Pad Thai", "southeast-asian"),
            ("Grandma's Pierogi", "eastern-european"),
            ("Mexican Lasagna", "mexican"),
            ("Best Pennsylvania Dutch Chicken Corn Soup", "american"),
        ):
            with self.subTest(name=name):
                self.assertEqual(cuisine_for_title(name), cuisine)

    def test_leaves_ambiguous_titles_unfiled(self):
        from .cuisines import cuisine_for_title

        for name in (
            "Chicken Curry", "Pork Dumplings", "Fried Rice", "French Toast Casserole",
            "Mushroom Swiss Burger", "Ham and Swiss Dip", "Cream Cheese Danish Coffeecake",
            "Vanilla Cupcakes with Swiss Meringue Buttercream", "Chocolate Champagne Cake",
        ):
            with self.subTest(name=name):
                self.assertEqual(cuisine_for_title(name), "")


class AssignCuisinesTests(TestCase):
    def test_fills_a_blank_cuisine_from_the_title_but_keeps_a_tagged_one(self):
        from io import StringIO

        from django.core.management import call_command

        from .models import Recipe

        blank = Recipe.objects.create(slug="a", name="Chicken Enchiladas")
        tagged = Recipe.objects.create(slug="b", name="Beef Tacos", cuisine="american")

        call_command("assign_cuisines", stdout=StringIO())

        blank.refresh_from_db()
        tagged.refresh_from_db()
        self.assertEqual((blank.cuisine, tagged.cuisine), ("mexican", "american"))
