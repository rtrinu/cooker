import json, re
from recipes.models import Recipe
from recipes.matching import significant, tokenize
from recipes.finder import find_recipes

# Lines the PDF parser merged; split back into the card's own ingredients.
MERGED = {
 "Frozen chopped spinach, thawed, drained eggs, beaten": ["Frozen chopped spinach, thawed, drained", "Eggs, beaten"],
 "Canned low-sodium tomato paste chips Low-sodium tortilla chips": ["Canned low-sodium tomato paste", "Low-sodium tortilla chips"],
 "Low-sodium soy sauce leaves Fresh romaine lettuce, outer leaves": ["Low-sodium soy sauce", "Fresh romaine lettuce, outer leaves"],
 "Fresh avocado, peeled, pitted, sliced quarters Fresh limes, quartered": ["Fresh avocado, peeled, pitted, sliced", "Fresh limes, quartered"],
 "Ground black pepper fennel seed": ["Ground black pepper", "Fennel seed"],
 "Vegetable oil small pepper Dried New Mexican chili pepper": ["Vegetable oil", "Dried New Mexican chili pepper"],
 "C anned low-sodium black beans, drained, rinsed": ["Canned low-sodium black beans, drained, rinsed"],
 "chips Low-sodium tortilla chips": ["Low-sodium tortilla chips"],
}
SPLIT_NAMES = {"Eggs, beaten": "eggs", "Fennel seed": "fennel seed", "Dried New Mexican chili pepper": "dried chili pepper", "Fresh romaine lettuce, outer leaves": "romaine lettuce", "Low-sodium tortilla chips": "tortilla chips", "Fresh limes, quartered": "limes"}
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
    if name in SPLIT_NAMES: return SPLIT_NAMES[name]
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
        parts = MERGED.get(ing.name, [ing.name])
        for j, part in enumerate(parts):
            toks = sorted(set(significant(tokenize(part))))
            q = (l.quantity_text or "").strip() if j == 0 else ""
            lines.append({"n": display(part), "t": toks, "q": q})
    p = r.nutrition_reference if hasattr(r, "nutrition_reference") else None
    out.append({"slug": r.slug, "name": clean_title(r.name), "serves": r.servings,
                "size": r.serving_size, "lines": lines, "url": r.source_url,
                "steps": []})
data = json.load(open("recipes/data/team-nutrition-recipes.json"))
byname = {x["name"]: x for x in data["recipes"]}
for o, r in zip(out, Recipe.objects.order_by("name")):
    src = byname[r.name]
    o["steps"] = src["directions"]
    o["kcal"] = src["nutrients"]["kcal"]; o["protein"] = src["nutrients"]["protein_g"]
    o["carbs"] = src["nutrients"]["carbs_g"]; o["fat"] = src["nutrients"]["fat_g"]; o["fiber"] = src["nutrients"]["fiber_g"]
meta = {k: data[k] for k in ("source","source_title","source_url","license","attribution","collection")}
json.dump({"meta": meta, "recipes": out}, open("/tmp/claude-0/-home-user-cooker/ac711dc2-22d1-5b48-b285-5c731bc478ca/scratchpad/work/recipes.json","w"), ensure_ascii=False, separators=(",",":"))
print(len(out), "recipes")
print(meta)
print(sum(len(o["steps"]) for o in out), "steps")
