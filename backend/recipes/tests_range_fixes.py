"""Regression tests for the final branch review of nutrition ranges."""

import json
from collections import namedtuple
from datetime import datetime, timezone as dt_timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from django.contrib.admin.sites import site
from django.contrib.auth import get_user_model
from django.test import RequestFactory, SimpleTestCase, TestCase

from .estimate_rules import is_negligible
from .fixtures_nutrition import card, food
from .links import _score, import_reviewed
from .matching import card_terms
from .models import IngredientLink
from .nutrition_ranges import line_range
from .units import parse_quantity

Named = namedtuple("Named", "name")


class NegligibleNameTests(SimpleTestCase):
    """C1: USDA qualifiers such as "without salt" must not make a food negligible."""

    def test_real_foods_with_seasoning_words_are_not_negligible(self):
        for name in (
            "Butter, without salt",
            "Potatoes, boiled, cooked in skin, flesh, without salt",
            "Tomato products, canned, paste, without salt added",
            "Nuts, coconut milk, canned (liquid expressed from grated meat and water)",
            "Chickpeas, mature seeds, canned, drained, rinsed in tap water",
            "Peanut butter, smooth style, without salt",
            "Pork, cured, salt pork, raw",
            "Sugar, cinnamon",
            "chicken broth or water",
            "milk, boiled with cinnamon",
            "ON Vanilla Ice Cream Protein Powder",
            "salt pork",
            "coconut water",
        ):
            self.assertFalse(is_negligible(name), name)

    def test_seasonings_stay_negligible(self):
        for name in (
            "Salt, table",
            "Water, tap, drinking",
            "Spices, pepper, black",
            "Spices, cinnamon, ground",
            "Leavening agents, baking soda",
            "Kosher salt",
            "sea salt, to taste",
            "salt and pepper",
            "freshly ground black pepper",
            "dried oregano",
        ):
            self.assertTrue(is_negligible(name), name)


class NegligibleLineTests(TestCase):
    def test_unsalted_butter_line_counts_its_calories(self):
        butter = food("Butter, without salt", kcal=717, measures=[("cup", 227)])
        IngredientLink.objects.create(source=butter, target=butter, status="auto", score=1.0,
                                      candidates=[{"id": butter.pk, "name": butter.name, "score": 1.0}])
        line = line_range(butter, "1 cup", "1 cup unsalted butter")
        self.assertNotEqual(line.state, "negligible")
        self.assertGreater(line.nutrients["kcal"][0], 1000)

    def test_reviewed_link_overrides_name_rule(self):
        salt = card("salt")
        table = food("Salt, table", kcal=0, measures=[("tsp", 6)])
        IngredientLink.objects.create(source=salt, target=table, status="reviewed", score=1.0)
        self.assertEqual(line_range(salt, "1 tsp", "1 tsp salt").state, "calculated")
        # With no amount the name rule still covers it.
        self.assertEqual(line_range(salt, "", "salt to taste").state, "negligible")


class TrapWordTests(SimpleTestCase):
    """I1: trap words that are also stopwords ("frozen", "dried") must still bite."""

    def test_frozen_and_dried_candidates_are_penalised(self):
        self.assertLess(_score(card_terms("yogurt"), Named("Frozen yogurts, chocolate")), 0.25)
        self.assertLess(_score(card_terms("beef"), Named("Beef, cured, dried")), 0.25)

    def test_card_with_the_word_is_not_penalised(self):
        self.assertGreater(_score(card_terms("frozen peas"), Named("Peas, green, frozen")), 0.4)


class MatchScoreTests(TestCase):
    """I2: an unconfirmed match widens with its score and blocks when weak."""

    def auto(self, name, target, score):
        row = card(name)
        IngredientLink.objects.create(source=row, target=target, status="auto", score=score,
                                      candidates=[{"id": target.pk, "name": target.name, "score": score}])
        return row

    def test_weak_match_blocks(self):
        wine = food("Dry dessert wine", kcal=150)
        line = line_range(self.auto("dry brown lentils", wine, 0.157), "100 g", "100 g dry brown lentils")
        self.assertEqual((line.state, line.rule), ("blocked", "weak match"))

    def test_score_widens_range(self):
        beans = food("Beans, kidney", kcal=100)
        line = line_range(self.auto("kidney beans", beans, 0.6), "100 g", "100 g kidney beans")
        self.assertEqual(tuple(round(v, 1) for v in line.nutrients["kcal"]), (80.0, 120.0))

    def test_certain_match_does_not_widen(self):
        beans = food("Beans, kidney", kcal=100)
        line = line_range(self.auto("red kidney beans", beans, 1.0), "100 g", "100 g beans")
        # Only the ±10% data floor: no score margin.
        self.assertEqual(tuple(round(v, 1) for v in line.nutrients["kcal"]), (90.0, 110.0))


class ImportReviewedTests(TestCase):
    """I4: an older file row must not overwrite a newer review in the database."""

    def setUp(self):
        self.butter = card("Butter")
        self.x, self.y = food("Butter, X"), food("Butter, Y")

    def write(self, tmp, target, when):
        path = Path(tmp) / "links.json"
        path.write_text(json.dumps([{"source": "Butter", "target": target, "status": "reviewed",
                                     "reviewed_by": "owner", "reviewed_at": when}]))
        return path

    def test_older_file_row_keeps_newer_review(self):
        IngredientLink.objects.create(source=self.butter, target=self.y, status="reviewed", score=1.0,
                                      reviewed_at=datetime(2026, 12, 2, tzinfo=dt_timezone.utc))
        with TemporaryDirectory() as tmp:
            import_reviewed(self.write(tmp, "Butter, X", "2026-12-01T00:00:00+00:00"))
        self.assertEqual(IngredientLink.objects.get(source=self.butter).target, self.y)

    def test_newer_file_row_applies(self):
        IngredientLink.objects.create(source=self.butter, target=self.y, status="reviewed", score=1.0,
                                      reviewed_at=datetime(2026, 12, 1, tzinfo=dt_timezone.utc))
        with TemporaryDirectory() as tmp:
            import_reviewed(self.write(tmp, "Butter, X", "2026-12-02T00:00:00+00:00"))
        self.assertEqual(IngredientLink.objects.get(source=self.butter).target, self.x)

    def test_file_row_replaces_auto_link(self):
        IngredientLink.objects.create(source=self.butter, target=self.y, status="auto", score=0.5)
        with TemporaryDirectory() as tmp:
            import_reviewed(self.write(tmp, "Butter, X", "2026-12-01T00:00:00+00:00"))
        link = IngredientLink.objects.get(source=self.butter)
        self.assertEqual((link.target, link.status), (self.x, "reviewed"))


class WeightGuessTests(TestCase):
    """I6: printed ranges with a stated mass, and lost PDF fraction glyphs, widen."""

    def setUp(self):
        self.tomatoes = card("canned tomatoes")
        target = food("Tomatoes, canned", kcal=20, measures=[("cup", 240)])
        IngredientLink.objects.create(source=self.tomatoes, target=target, status="reviewed", score=1.0)

    def test_range_with_stated_mass_widens(self):
        line = line_range(self.tomatoes, "2 to 3 (14 oz) cans", "2 to 3 (14 oz) cans tomatoes")
        self.assertEqual(tuple(round(g) for g in line.grams), (794, 1191))
        self.assertEqual(line.state, "estimated")

    def test_lost_fraction_glyph_widens_to_next_whole(self):
        self.assertTrue(parse_quantity("2 L cups").lost_fraction)
        self.assertFalse(parse_quantity("2 cups").lost_fraction)
        line = line_range(self.tomatoes, "2 L cups", "2 L cups tomatoes")
        self.assertEqual(tuple(round(g) for g in line.grams), (480, 720))
        self.assertEqual((line.state, line.rule), ("estimated", "lost fraction"))


class AdminPickTests(TestCase):
    """I7: picking a different target in the form is a review."""

    def test_changed_target_marks_reviewed(self):
        user = get_user_model().objects.create_superuser("owner", "owner@example.com", "pw")
        request = RequestFactory().post("/")
        request.user = user
        a, b = food("Beans, a"), food("Beans, b")
        link = IngredientLink.objects.create(source=card("beans"), target=a, status="auto", score=0.5)
        link.target = b
        model_admin = site._registry[IngredientLink]
        model_admin.save_model(request, link, SimpleNamespace(changed_data=["target"]), True)
        link.refresh_from_db()
        self.assertEqual((link.target, link.status, link.reviewed_by), (b, "reviewed", "owner"))
