import json
from pathlib import Path
from tempfile import TemporaryDirectory

from django.test import TestCase

from .fixtures_nutrition import card, food, recipe
from .links import export_reviewed, import_reviewed, kcal_impact_for, link_ingredient, rank_candidates
from .matching import IngredientIndex
from .models import IngredientLink


class LinkTests(TestCase):
    def setUp(self):
        self.meatless = food("Chicken, meatless", kcal=224)
        self.breast = food("Chicken, broilers or fryers, breast, meat only, raw", kcal=120)
        self.cheddar = food("Cheese, cheddar", kcal=403)
        self.chicken = card("Chicken")
        self.bare = card("Unicorn dust")

    def index(self):
        return IngredientIndex()

    def test_trap_word_ranks_below_real_food(self):
        ranked = rank_candidates("Chicken", self.index())
        names = [c.ingredient.name for c in ranked]
        self.assertEqual(names[0], self.breast.name)
        self.assertIn(self.meatless.name, names)
        scores = {c.ingredient.name: c.score for c in ranked}
        self.assertLess(scores[self.meatless.name], scores[self.breast.name])

    def test_never_suggests_nutritionless_rows(self):
        names = [c.ingredient.name for c in rank_candidates("Chicken", self.index())]
        self.assertNotIn("Chicken", names)
        self.assertNotIn("Unicorn dust", names)

    def test_existing_usda_line_links_to_itself_as_auto(self):
        recipe(lines=[(self.cheddar, "100 g", "100 g cheddar")])
        link = link_ingredient(self.cheddar, self.index())
        self.assertEqual(link.target, self.cheddar)
        self.assertEqual(link.status, "auto")
        self.assertEqual(link.score, 1.0)

    def test_relink_keeps_reviewed(self):
        link = link_ingredient(self.chicken, self.index())
        link.status = "reviewed"
        link.target = self.meatless
        link.candidates = []
        link.save()
        again = link_ingredient(self.chicken, self.index())
        self.assertEqual(again.status, "reviewed")
        self.assertEqual(again.target, self.meatless)
        self.assertTrue(again.candidates)

    def test_export_import_roundtrip(self):
        link = link_ingredient(self.chicken, self.index())
        link.status = "reviewed"
        link.target = self.breast
        link.reviewed_by = "owner"
        link.save()
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "links.json"
            self.assertEqual(export_reviewed(path), 1)
            IngredientLink.objects.all().delete()
            applied, warnings = import_reviewed(path)
        self.assertEqual((applied, warnings), (1, []))
        restored = IngredientLink.objects.get(source=self.chicken)
        self.assertEqual((restored.status, restored.target), ("reviewed", self.breast))

    def test_import_skips_missing_target(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "links.json"
            path.write_text(json.dumps([{"source": "Chicken", "target": "Chicken, roasted on the moon", "status": "reviewed"}]))
            applied, warnings = import_reviewed(path)
        self.assertEqual(applied, 0)
        self.assertEqual(len(warnings), 1)

    def test_kcal_impact_sums_lines(self):
        target = food("Rice, white, cooked", kcal=100)
        rice = card("cooked rice")
        recipe(name="A", lines=[(rice, "200 g", "200 g cooked rice")])
        recipe(name="B", lines=[(rice, "200 g", "200 g cooked rice")])
        self.assertAlmostEqual(kcal_impact_for(rice, target), 400)
