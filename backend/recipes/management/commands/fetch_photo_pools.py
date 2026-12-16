"""List each dish's Commons photos, and fetch credits for the ones handed out.

For every article in ``data/dish_photos.json`` this finds its Commons
category (Wikidata's "Commons category", else the article's own name), lists
the photos in it with the article's lead image first, and saves them to
``data/dish_pools.json``. It then plans which recipe gets which photo (no
photo twice, see ``recipes.dish_photos.plan``) and fetches the author and
licence of every photo the plan uses into ``data/photo_files.json``.
"""

import json

from django.core.management.base import BaseCommand

from recipes.dish_photos import (
    DISH_POOLS,
    PHOTO_EXTENSIONS,
    PHOTO_FILES,
    file_name,
    load,
    load_dishes,
    plan,
)
from recipes.models import Recipe
from recipes.wikimedia import BATCH, COMMONS, WIKIDATA, WIKIPEDIA, Client

MAX_FILES = 1000


def save(path, data):
    ordered = {key: data[key] for key in sorted(data)}
    path.write_text(json.dumps(ordered, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


class Command(BaseCommand):
    help = "List Commons photos per dish and fetch credits for the photos recipes will use."

    def add_arguments(self, parser):
        parser.add_argument("--refresh", action="store_true", help="List pools again.")

    def categories(self, client, articles):
        """Commons category name per article."""
        items = {}
        for start in range(0, len(articles), BATCH):
            chunk = articles[start : start + BATCH]
            data = client.get(WIKIPEDIA, {
                "action": "query", "titles": "|".join(chunk),
                "prop": "pageprops", "ppprop": "wikibase_item",
            })
            for page in data.get("query", {}).get("pages", []):
                item = page.get("pageprops", {}).get("wikibase_item")
                if item:
                    items[item] = page["title"]
        found = {}
        ids = list(items)
        for start in range(0, len(ids), BATCH):
            chunk = ids[start : start + BATCH]
            data = client.get(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(chunk), "props": "claims"})
            for item, entity in data.get("entities", {}).items():
                claims = entity.get("claims", {}).get("P373") or []
                if claims:
                    value = claims[0].get("mainsnak", {}).get("datavalue", {}).get("value")
                    if value:
                        found[items[item]] = value
        return {article: found.get(article, article) for article in articles}

    def members(self, client, category):
        names = []
        params = {
            "action": "query", "list": "categorymembers", "cmtitle": f"Category:{category}",
            "cmtype": "file", "cmlimit": "500",
        }
        while len(names) < MAX_FILES:
            data = client.get(COMMONS, params)
            for member in data.get("query", {}).get("categorymembers", []):
                name = member["title"].removeprefix("File:").replace(" ", "_")
                if name.lower().endswith(PHOTO_EXTENSIONS):
                    names.append(name)
            more = data.get("continue")
            if not more:
                break
            params = {**params, **more}
        return names

    def handle(self, *args, **options):
        client = Client()
        dishes = load_dishes()
        leads = {}
        for dish in dishes.values():
            leads.setdefault(dish["article"], file_name(dish["file_page"]))

        pools = {} if options["refresh"] else load(DISH_POOLS)
        todo = sorted(article for article in leads if article not in pools)
        self.stdout.write(f"Listing photos for {len(todo)} dishes")
        categories = self.categories(client, todo)
        for count, article in enumerate(todo, 1):
            files = self.members(client, categories[article])
            lead = leads[article]
            pools[article] = [lead] + [name for name in files if name != lead]
            if count % 50 == 0:
                save(DISH_POOLS, pools)
                self.stdout.write(f"  {count} dishes listed")
        save(DISH_POOLS, pools)

        recipes = list(Recipe.objects.exclude(source="usda-team-nutrition").order_by("id").values_list("id", "name"))
        known = load(PHOTO_FILES)
        bad = set()
        for _ in range(4):
            chosen = plan(recipes, dishes, pools, usable=self.usable(pools, known, bad))
            needed = sorted({name for _, name in chosen.values()} - set(known) - bad)
            if not needed:
                break
            self.stdout.write(f"Fetching credits for {len(needed)} photos")
            info = client.file_info(needed)
            for name in needed:
                item = info.get(name)
                if item and item["license"]:
                    known[name] = item
                else:
                    bad.add(name)
            save(PHOTO_FILES, known)
        self.stdout.write(self.style.SUCCESS(
            f"{len(pools)} dishes, {sum(map(len, pools.values()))} photos listed; "
            f"{len(chosen)} recipes planned; {len(known)} credited photos saved"
        ))

    @staticmethod
    def usable(pools, known, bad):
        # Every listed photo except those found to have no usable licence.
        return {name for pool in pools.values() for name in pool if name not in bad}
