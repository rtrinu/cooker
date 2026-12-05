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
