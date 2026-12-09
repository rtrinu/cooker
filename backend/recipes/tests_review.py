from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from .fixtures_nutrition import card, food, recipe
from .models import IngredientLink, NutritionRange

QUEUE = reverse("admin:recipes_ingredientlink_changelist")


class ReviewQueueTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_superuser("owner", "owner@example.com", "pw")
        self.client.force_login(user)
        self.lentils = food("Lentils, raw", kcal=100, measures=[("cup", 200)])

    def link(self, name, impact, target=None, status="auto"):
        source = card(name)
        target = target or self.lentils
        return IngredientLink.objects.create(
            source=source,
            target=target,
            status=status,
            score=0.8,
            kcal_impact=impact,
            candidates=[{"id": target.pk, "name": target.name, "score": 0.8}],
        )

    def test_queue_orders_by_calorie_impact(self):
        self.link("small thing", 10)
        self.link("big thing", 900)
        html = self.client.get(QUEUE).content.decode()
        self.assertLess(html.index("big thing"), html.index("small thing"))

    def test_accept_top_reviews_and_recomputes(self):
        link = self.link("lentils", 200)
        dish = recipe(lines=[(link.source, "1 cup", "1 cup lentils")])
        self.client.post(QUEUE, {"action": "accept_top", "_selected_action": [link.pk]})
        link.refresh_from_db()
        self.assertEqual((link.status, link.reviewed_by), ("reviewed", "owner"))
        self.assertEqual(NutritionRange.objects.get(recipe=dish).status, "calculated")

    def test_progress_line(self):
        self.link("reviewed thing", 80, status="reviewed")
        self.link("open thing", 20)
        html = self.client.get(QUEUE).content.decode()
        self.assertIn("covering 80% of estimated calories", html)


from io import StringIO  # noqa: E402

from django.core.management import call_command  # noqa: E402
from django.core.management.base import CommandError  # noqa: E402

from .models import NutritionReference  # noqa: E402
from .review import range_accuracy  # noqa: E402


class LaunchCheckTests(TestCase):
    def setUp(self):
        self.lentils = food("Lentils, raw", kcal=100, measures=[("cup", 200)])
        IngredientLink.objects.create(source=self.lentils, target=self.lentils, status="reviewed", score=1,
                                      kcal_impact=50,
                                      candidates=[{"id": self.lentils.pk, "name": self.lentils.name, "score": 1}])

    def referenced(self, name, printed_kcal):
        dish = recipe(name=name, servings=2, lines=[(self.lentils, "1 cup", "1 cup lentils")])
        NutritionReference.objects.create(recipe=dish, kcal=printed_kcal)
        return dish

    def test_range_accuracy_counts_inside(self):
        self.referenced("Inside", 100)
        self.referenced("Outside", 300)
        result = range_accuracy(NutritionReference.objects.all())
        self.assertEqual((result["checked"], result["inside"]), (2, 1))
        self.assertEqual(result["inside_share"], 0.5)
        self.assertAlmostEqual(result["median_width"], 0.2)

    def test_launch_check_fails_below_gate(self):
        self.referenced("Inside", 100)
        IngredientLink.objects.create(source=card("open thing"), status="auto", kcal_impact=50)
        out = StringIO()
        with self.assertRaises(CommandError):
            call_command("nutrition_launch_check", stdout=out)
        self.assertIn("coverage 50% < 80%: FAIL", out.getvalue())
        self.assertIn("inside 100% >= 80%: pass", out.getvalue())
        self.assertIn("median width 20% <= 35%: pass", out.getvalue())

    def test_validate_ranges_reports(self):
        self.referenced("Inside", 100)
        out = StringIO()
        call_command("validate_nutrition", "--ranges", stdout=out)
        self.assertIn("1 of 1 inside (100%)", out.getvalue())
