import json, re
from recipes.models import Recipe
from recipes.matching import significant, tokenize
from recipes.finder import find_recipes

MERGED = {
 "Frozen chopped spinach, thawed, drained eggs, beaten": "spinach and eggs",
 "Canned low-sodium tomato paste chips Low-sodium tortilla chips": "tomato paste and tortilla chips",
 "Low-sodium soy sauce leaves Fresh romaine lettuce, outer leaves": "soy sauce and romaine",
 "Fresh avocado, peeled, pitted, sliced quarters Fresh limes, quartered": "avocado and limes",
 "Ground black pepper fennel seed": "black pepper and fennel seed",
 "Vegetable oil small pepper Dried New Mexican chili pepper": "oil and dried chili pepper",
 "C anned low-sodium black beans, drained, rinsed": "black beans",
 "chips Low-sodium tortilla chips": "tortilla chips",
}
NAMED = {
 "Egg, beaten": "eggs", "Enriched all-purpose flour": "all-purpose flour",
 "Extra virgin olive oil": "olive oil", "Raw ground turkey, lean": "ground turkey",
 "Tilapia fish filets, raw,": "tilapia fillets", "Cooked diced chicken,": "chicken",
 "Cooked chicken strips": "chicken strips", "Fresh Lime juice": "lime juice",
 "Fresh lime juice (optional)": "lime juice", "Fresh lemon, juiced": "lemon",
 "Lemon zest (make zest from juiced lemon)": "lemon zest",
 "Mini whole-wheat rolls (small dinner roll size)": "whole-wheat rolls",
 "Whole-wheat lasagna sheets, no-boil, 3 ½” x 7” sheets": "whole-wheat lasagna sheets",
 "Low-fat, reduced-sodium cream of chicken soup": "cream of chicken soup",
 "Pepitas/Pumpkin seeds": "pumpkin seeds", "Low-fat granola, no fruit": "granola",
 "Brown and wild rice blend, dry": "brown and wild rice",
 "Brown rice, long-grain, regular, dry": "brown rice",
 "Lentils, green or brown, dry": "lentils",
 "Canned low-sodium garbanzo beans (chickpeas), drained, rinsed": "chickpeas",
 "Canned low-sodium garbanzo beans (chickpeas), with liquid": "chickpeas",
 "Low-sodium meatless spaghetti sauce": "spaghetti sauce",
 "Fat-free half and half": "half and half",
}
DROP = r"^(fresh|frozen|canned|cooked|raw|low-sodium|low-fat|reduced-fat|reduced-sodium|fat-free|extra-lean|lean|light)\s+"
def display(name):
    if name in MERGED: return MERGED[name]
    if name in NAMED: return NAMED[name]
    s = re.sub(r"\s*\([^)]*\)", "", name).replace("*","")
    s = s.split(",")[0].strip()
    prev = None
    while prev != s:
        prev = s; s = re.sub(DROP, "", s, flags=re.I)
    s = s.strip().rstrip(",")
    keep_case = {"Dijon","Swiss","Navy","Mexican","Worcestershire","Granny","Smith"}
    s = " ".join(w if w in keep_case else w.lower() for w in s.split())
    return s

def clean_title(t):
    return re.sub(r"\s*\([^)]*\)", "", t).replace("’","’").strip()

out = []
for r in Recipe.objects.prefetch_related("ingredients__ingredient").order_by("name"):
    seen = {}
    lines = []
    for l in r.ingredients.all():
        ing = l.ingredient
        if ing.id in seen: continue
        seen[ing.id] = 1
        toks = sorted(set(significant(tokenize(ing.name))) | {t for a in (ing.aliases or []) for t in significant(tokenize(a))})
        lines.append({"n": display(ing.name), "raw": ing.name, "t": toks})
    p = r.nutrition_reference if hasattr(r, "nutrition_reference") else None
    out.append({"slug": r.slug, "name": clean_title(r.name), "serves": r.servings,
                "size": r.serving_size, "lines": lines, "url": r.source_url})
data = json.load(open("recipes/data/team-nutrition-recipes.json"))
byname = {x["name"]: x for x in data["recipes"]}
for o, r in zip(out, Recipe.objects.order_by("name")):
    src = byname[r.name]
    o["kcal"] = src["nutrients"]["kcal"]; o["protein"] = src["nutrients"]["protein_g"]
    o["carbs"] = src["nutrients"]["carbs_g"]; o["fat"] = src["nutrients"]["fat_g"]; o["fiber"] = src["nutrients"]["fiber_g"]
meta = {k: data[k] for k in ("source","source_title","source_url","license","attribution","collection")}
json.dump({"meta": meta, "recipes": out}, open("/tmp/claude-0/-home-user-cooker/ac711dc2-22d1-5b48-b285-5c731bc478ca/scratchpad/work/recipes.json","w"), ensure_ascii=False, separators=(",",":"))
print(len(out), "recipes")
print(meta)
names = sorted({l["n"] for o in out for l in o["lines"]})
print(len(names), "display names"); print(" | ".join(names))
