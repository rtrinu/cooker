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
import re
import shutil
import ssl
import subprocess
import time
from collections import Counter
from html import unescape
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.core.management.base import BaseCommand

from recipes.dish_photos import ARTICLES, DISH_PHOTOS, dish_terms, is_dish, load
from recipes.models import Recipe

WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
COMMONS = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "CookerRecipeApp/1.0 (dish photo lookup; python-urllib)"
BATCH = 50
WIDTH = 640
# Endings that name a thing other than the dish when looked up alone.
SKIP_TERMS = {
    "bars", "bites", "balls", "mix", "cream", "cheese", "chicken", "eggs",
    "beans", "rice", "potatoes", "squash", "mushrooms", "peppers", "ribs",
    "chops", "steak", "fries", "sauce", "dip", "cups", "squares", "sticks",
    "wings", "rolls", "boats", "delight", "surprise", "special", "treats",
    "best", "easy", "quick", "classic", "homemade", "favorite", "deluxe",
}


def tags_out(text):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", text or ""))).strip()


class Command(BaseCommand):
    help = "Look up example dish photos on Wikipedia for common recipe-name endings."

    def add_arguments(self, parser):
        parser.add_argument("--min-recipes", type=int, default=3)
        parser.add_argument("--limit", type=int, default=0, help="Look up at most this many endings.")
        parser.add_argument("--refresh", action="store_true", help="Look up endings already in the file again.")

    use_curl = False

    def curl(self, address):
        done = subprocess.run(
            ["curl", "-sS", "--fail", "--max-time", "30", "-A", USER_AGENT, address],
            capture_output=True, check=False,
        )
        if done.returncode:
            raise OSError(done.stderr.decode("utf-8", "replace").strip())
        return done.stdout.decode("utf-8")

    def get(self, url, params):
        params = {**params, "format": "json", "formatversion": "2"}
        address = f"{url}?{urlencode(params)}"
        request = Request(address, headers={"User-Agent": USER_AGENT})
        for attempt in range(6):
            try:
                if self.use_curl:
                    return json.loads(self.curl(address))
                with urlopen(request, timeout=30) as response:
                    return json.load(response)
            except OSError as error:
                # Some Windows Pythons read an expired root from the system
                # store; curl checks the same certificates with the system's
                # own verifier, so use it instead (still verified).
                if isinstance(getattr(error, "reason", error), ssl.SSLCertVerificationError) and shutil.which("curl"):
                    self.use_curl = True
                    continue
                if attempt == 5:
                    raise
                # Wikimedia answers 429 when asked too fast: back off.
                time.sleep(5 * 2 ** attempt)
        return {}

    def handle(self, *args, **options):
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
            data = self.get(WIKIPEDIA, {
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
            time.sleep(2)

        files = sorted({item["file"] for item in found.values()})
        info = {}
        for start in range(0, len(files), BATCH):
            chunk = files[start : start + BATCH]
            data = self.get(COMMONS, {
                "action": "query",
                "titles": "|".join(f"File:{name}" for name in chunk),
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiurlwidth": str(WIDTH),
                "iiextmetadatafilter": "Artist|LicenseShortName|UsageTerms",
            })
            query = data.get("query", {})
            back = {step["to"]: step["from"] for step in query.get("normalized", [])}
            for page in query.get("pages", []):
                image = (page.get("imageinfo") or [None])[0]
                if not image:
                    continue
                meta = image.get("extmetadata", {})
                name = back.get(page["title"], page["title"]).removeprefix("File:")
                info[name.replace(" ", "_")] = {
                    "image": image.get("thumburl") or image["url"],
                    "file_page": image["descriptionurl"],
                    "artist": tags_out(meta.get("Artist", {}).get("value")),
                    "license": tags_out(meta.get("LicenseShortName", {}).get("value")),
                }
            time.sleep(2)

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
