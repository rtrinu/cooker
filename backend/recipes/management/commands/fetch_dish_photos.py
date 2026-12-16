"""Look up an example photo for each common recipe-name ending.

Takes the name endings that at least ``--min-recipes`` recipes share
("banana bread", "lasagna"), asks Wikipedia for the article of that name and
its lead image, keeps the ones whose article reads as a dish, and asks
Wikimedia Commons for each image's licence and author. The answers go to
``recipes/data/dish_photos.json``; run ``assign_photos`` afterwards.

Wikipedia lead images are free-licensed (the API leaves out non-free ones),
and the credit and licence are stored with each photo.
"""

import json
from collections import Counter

from django.core.management.base import BaseCommand

from recipes.dish_photos import ARTICLES, DISH_PHOTOS, dish_terms, is_dish, load
from recipes.models import Recipe
from recipes.wikimedia import BATCH, WIKIPEDIA, Client

# Endings that name a thing other than the dish when looked up alone.
SKIP_TERMS = {
    "bars", "bites", "balls", "mix", "cream", "cheese", "chicken", "eggs",
    "beans", "rice", "potatoes", "squash", "mushrooms", "peppers", "ribs",
    "chops", "steak", "fries", "sauce", "dip", "cups", "squares", "sticks",
    "wings", "rolls", "boats", "delight", "surprise", "special", "treats",
    "best", "easy", "quick", "classic", "homemade", "favorite", "deluxe",
}


class Command(BaseCommand):
    help = "Look up example dish photos on Wikipedia for common recipe-name endings."

    def add_arguments(self, parser):
        parser.add_argument("--min-recipes", type=int, default=3)
        parser.add_argument("--limit", type=int, default=0, help="Look up at most this many endings.")
        parser.add_argument("--refresh", action="store_true", help="Look up endings already in the file again.")

    def handle(self, *args, **options):
        client = Client()
        counts = Counter()
        for name in Recipe.objects.values_list("name", flat=True):
            for term in dish_terms(name):
                counts[term] += 1
        known = load(DISH_PHOTOS)
        tried = set(known.get("_none", []))
        terms = [
            term for term, n in counts.most_common()
            if term in ARTICLES and (options["refresh"] or term not in known)
        ] + [
            term for term, n in counts.most_common()
            if term not in ARTICLES
            if n >= options["min_recipes"] and term not in SKIP_TERMS
            and (options["refresh"] or (term not in known and term not in tried))
        ]
        if options["limit"]:
            terms = terms[: options["limit"]]
        self.stdout.write(f"Looking up {len(terms)} name endings")

        found = {}
        for start in range(0, len(terms), BATCH):
            chunk = terms[start : start + BATCH]
            titles = {term: ARTICLES.get(term) or term[:1].upper() + term[1:] for term in chunk}
            data = client.get(WIKIPEDIA, {
                "action": "query",
                "titles": "|".join(titles.values()),
                "prop": "pageimages|description|pageprops",
                "piprop": "name",
                "ppprop": "disambiguation",
                "redirects": "1",
            })
            query = data.get("query", {})
            moved = {}
            for step in query.get("normalized", []) + query.get("redirects", []):
                moved[step["from"]] = step["to"]
            pages = {page["title"]: page for page in query.get("pages", [])}
            for term, title in titles.items():
                while title in moved:
                    title = moved[title]
                page = pages.get(title)
                if (
                    page and not page.get("missing") and page.get("pageimage")
                    and "disambiguation" not in page.get("pageprops", {})
                    and (term in ARTICLES or is_dish(page.get("description")))
                ):
                    found[term] = {"article": page["title"], "file": page["pageimage"],
                                   "description": page.get("description", "")}
                else:
                    tried.add(term)

        info = client.file_info(sorted({item["file"].replace(" ", "_") for item in found.values()}))

        added = 0
        for term, item in found.items():
            photo = info.get(item["file"].replace(" ", "_"))
            if not photo or not photo["license"]:
                tried.add(term)
                continue
            known[term] = {"article": item["article"], "description": item["description"], **photo}
            added += 1
        known["_none"] = sorted(tried - set(known))
        ordered = {key: known[key] for key in sorted(known)}
        DISH_PHOTOS.write_text(json.dumps(ordered, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(
            f"{added} endings have a photo ({len(known) - 1} in all); {len(known['_none'])} have none"
        ))
