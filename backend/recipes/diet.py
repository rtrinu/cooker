"""Estimate dietary tags from a recipe's ingredient lines.

A tag is a claim about what the recipe does *not* contain, so the rules only
remove tags: a line that names a blocking food removes the tag, and nothing
can add one back. Unknown or processed ingredients (a bottled dressing, a cake
mix) are not looked inside, which is why the tags are labelled as estimates in
the UI and users are told to check product labels.

"Halal" is halal-friendly: no pork, lard, alcohol or gelatin was found. How
the meat was slaughtered isn't in an ingredient list, so a tagged recipe that
uses meat still needs halal meat, and the recipe page says so. Kosher is not
estimated: it also depends on how meat and dairy are combined.
:attr:`DietProfile.contains` names pork, alcohol and shellfish for anyone who
wants to know.

Each rule is a regular expression matched against the lower-cased ingredient
line. An exemption pattern removes the phrases that look like a blocking food
but are not one ("coconut milk", "cream of tartar") before the rule is tried.
"""

import re
from dataclasses import dataclass, field

from .completeness import is_incomplete, missing_ingredients

TAG_ORDER = (
    "vegetarian", "vegan", "pescatarian", "dairy-free", "gluten-free", "nut-free", "halal",
)
CONTAINS_ORDER = ("pork", "alcohol", "shellfish")


def _words(*words):
    return r"\b(?:" + "|".join(words) + r")\b"


MEAT_FREE_MARKERS = re.compile(
    r"\b(?:vegetarian|vegan|meatless|plant[- ]based|meat[- ]free)\b"
)

PORK = _words(
    r"pork", r"bacon", r"ham", r"hams", r"prosciutto", r"pancetta", r"lard",
    r"chorizo", r"pepperoni", r"salami", r"guanciale", r"spare ?ribs",
    # Sausages that are pork unless the line says otherwise.
    r"italian sausages?", r"breakfast sausages?", r"bratwursts?", r"kielbasa",
    r"andouille", r"mortadella",
)
SHELLFISH = _words(
    r"shrimps?", r"prawns?", r"crabs?", r"crabmeat", r"lobsters?",
    r"craw(?:fish|dads?)", r"crayfish", r"clams?", r"mussels?", r"oysters?",
    r"scallops?", r"squid", r"calamari", r"octopus", r"langoustines?",
)
FISH = _words(
    r"fish", r"salmon", r"tuna", r"cod", r"tilapia", r"halibut", r"trout",
    r"anchov(?:y|ies)", r"sardines?", r"mackerel", r"catfish", r"swordfish",
    r"mahi", r"snapper", r"caviar", r"roe", r"worcestershire",
)
# Meat that isn't fish or seafood: it blocks "pescatarian", and a halal
# recipe with it needs halal-certified meat.
LAND_MEAT = re.compile(
    "|".join(
        (
            PORK,
            _words(
                r"beef", r"steaks?", r"veal", r"sausages?", r"chicken",
                r"turkey", r"duck", r"goose", r"lamb", r"mutton", r"venison",
                r"bison", r"rabbit", r"meats?", r"meatballs?", r"hot dogs?",
                r"frankfurters?", r"bratwurst", r"kielbasa", r"jerky",
                r"brisket", r"oxtail", r"liver", r"giblets", r"drippings",
                r"suet", r"gelatin", r"marshmallows?", r"bone", r"bones",
                r"pot roast", r"chuck roast", r"rump roast", r"ground round",
                r"goat",
            ),
        )
    )
)
MEAT = re.compile("|".join((LAND_MEAT.pattern, SHELLFISH, FISH)))
MEAT_EXEMPT = re.compile(
    r"\b(?:goat(?:'s)? (?:cheese|milk)|oyster (?:mushrooms?|crackers?)|vegetable (?:broth|stock)"
    r"|fish[- ]shaped)\b"
)

DAIRY = re.compile(
    _words(
        r"milk", r"butter", r"cheeses?", r"cream", r"creamer", r"yogh?urt",
        r"ghee", r"whey", r"casein", r"buttermilk", r"half[- ]and[- ]half",
        r"custard", r"parmesan", r"mozzarella", r"cheddar", r"ricotta",
        r"feta", r"brie", r"gouda", r"gruyere", r"mascarpone", r"paneer",
        r"provolone", r"romano", r"asiago", r"monterey jack", r"queso",
        r"cotija", r"kefir", r"chocolate chips", r"semi-?sweet chocolate",
        r"milk chocolate", r"white chocolate", r"whipped topping",
        r"cool whip", r"caramels?", r"alfredo", r"ranch",
    )
)
DAIRY_EXEMPT = re.compile(
    r"\b(?:(?:coconut|almond|soy|soya|oat|rice|cashew|hemp|plant|vegan|"
    r"non-?dairy|dairy-free)[- ](?:milk|butter|cream|creamer|yogh?urt|cheeses?)"
    r"|(?:peanut|nut|apple|cocoa|shea|sunflower(?: seed)?|almond|cashew|"
    r"pumpkin)[- ]butter|cream of tartar|coconut cream|cream of coconut|"
    r"butternut|butterhead|butter (?:lettuce|beans?)|dairy-free[^,;]*|vegan[^,;]*)"
)

ANIMAL = re.compile(
    _words(
        r"eggs?", r"egg (?:whites?|yolks?)", r"yolks?", r"mayonnaise", r"mayo",
        r"honey", r"meringue", r"aioli",
    )
)
ANIMAL_EXEMPT = re.compile(
    r"\b(?:eggplants?|egg-?free|vegan[^,;]*|egg replacer|honeydew|"
    r"honeycrisp)\b"
)

GLUTEN = re.compile(
    _words(
        r"flours?", r"wheat", r"breads?", r"breadcrumbs?", r"crumbs", r"panko",
        r"croutons?", r"pasta", r"spaghetti", r"macaroni", r"penne",
        r"fettuccine", r"linguine", r"lasagna", r"noodles?", r"couscous",
        r"bulgur", r"farro", r"barley", r"rye", r"malt(?:ed)?", r"spelt",
        r"semolina", r"seitan", r"orzo", r"gnocchi", r"ravioli", r"tortellini",
        r"dumplings?", r"wontons?", r"tortillas?", r"pitas?", r"naan",
        r"bagels?", r"buns?", r"rolls?", r"biscuits?", r"crackers?",
        r"pretzels?", r"graham", r"cookies?", r"cake mix", r"brownie mix",
        r"pie crusts?", r"pie shells?", r"pastry", r"phyllo", r"filo",
        r"dough", r"croissants?", r"muffins?", r"waffles?", r"pancake mix",
        r"baking mix", r"bisquick", r"cereal", r"oats", r"oatmeal", r"granola",
        r"beer", r"ale", r"lager", r"stout", r"soy sauce", r"shoyu",
        r"teriyaki", r"hoisin", r"worcestershire", r"gravy", r"bouillon",
        r"stuffing", r"breaded", r"batter", r"ladyfingers", r"wafers?",
        r"cones?", r"seasoning mix", r"soup mix", r"cream of \w+ soup",
        r"stock cubes?", r"tempura", r"udon", r"ramen", r"soba",
        r"angel food", r"pound cake", r"sponge cake", r"doughnuts?", r"donuts?",
    )
)
GLUTEN_EXEMPT = re.compile(
    r"\b(?:gluten[- ]free[^,;]*|(?:rice|almond|coconut|corn|tapioca|potato|"
    r"chickpea|garbanzo(?: bean)?|cassava|sorghum|arrowroot|millet|teff|"
    r"quinoa|buckwheat)[- ](?:flour|noodles?|pasta|tortillas?|crackers?|"
    r"bread crumbs|breadcrumbs)|rice vermicelli|corn ?flour|buckwheat|"
    r"tamari)\b"
)

NUTS = re.compile(
    _words(
        r"almonds?", r"walnuts?", r"pecans?", r"cashews?", r"peanuts?",
        r"pistachios?", r"hazelnuts?", r"filberts?", r"macadamias?",
        r"brazil nuts?", r"pine nuts?", r"pignoli", r"nuts?", r"praline",
        r"marzipan", r"nutella", r"gianduja", r"almond (?:extract|milk|flour)",
        r"peanut butter", r"nut butter",
    )
)
NUTS_EXEMPT = re.compile(r"\b(?:nut[- ]free[^,;]*|nutmeg)\b")

ALCOHOL = re.compile(
    _words(
        r"wine", r"beer", r"ale", r"lager", r"stout", r"rum", r"vodka",
        r"whiske?y", r"bourbon", r"brandy", r"cognac", r"gin", r"tequila",
        r"liqueur", r"sherry", r"sake", r"mirin", r"champagne", r"prosecco",
        r"vermouth", r"kahlua", r"amaretto", r"schnapps", r"hard cider",
        r"marsala", r"port", r"triple sec", r"grand marnier", r"cointreau",
        r"mezcal", r"scotch", r"irish cream", r"spirits", r"limoncello",
    )
)
ALCOHOL_EXEMPT = re.compile(
    r"\b(?:(?:red |white |rice |sherry |champagne |balsamic |cider |malt )?"
    r"(?:wine )?vinegar|\w+ extract|ginger ale|root beer|"
    r"non-?alcoholic[^,;]*|alcohol-free[^,;]*|portobello|portabella|"
    r"rum flavou?ring)\b"
)
# Animal products that are not halal unless certified: gelatin is usually
# from pork, and so are marshmallows and gelatin desserts.
NOT_HALAL = re.compile(
    _words(
        r"gelatine?", r"marshmallows?", r"marshmallow creme",
        r"marshmallow fluff", r"jell-?o", r"blood", r"lard",
    )
)
NOT_HALAL_EXEMPT = re.compile(
    r"\b(?:(?:halal|kosher|vegan|vegetarian|agar|plant[- ]based)[- ]"
    r"(?:gelatine?|marshmallows?)|agar(?:[- ]agar)?|blood orange)\b"
)
PORK_EXEMPT = re.compile(r"\b(?:turkey (?:bacon|ham)|vegetarian[^,;]*|vegan[^,;]*|"
                         r"(?:beef|turkey|chicken|lamb|halal)(?: italian| breakfast)? "
                         r"(?:pepperoni|sausages?|bratwursts?|kielbasa|andouille|mortadella))\b")


@dataclass
class DietProfile:
    tags: list[str] = field(default_factory=list)
    contains: list[str] = field(default_factory=list)


def _hits(pattern, exempt, line):
    return bool(pattern.search(exempt.sub(" ", line)))


def classify(lines):
    """Return a :class:`DietProfile` for an iterable of ingredient lines.

    An empty recipe gets no tags: "contains nothing" is not evidence.
    """
    lines = [" ".join(str(line or "").lower().split()) for line in lines]
    lines = [line for line in lines if line]
    if not lines:
        return DietProfile()

    blocked = set()
    found = set()
    for line in lines:
        meat_free = bool(MEAT_FREE_MARKERS.search(line))
        if not meat_free and _hits(MEAT, MEAT_EXEMPT, line):
            blocked.update(("vegetarian", "vegan"))
        if not meat_free and _hits(LAND_MEAT, MEAT_EXEMPT, line):
            blocked.add("pescatarian")
        if _hits(DAIRY, DAIRY_EXEMPT, line):
            blocked.update(("vegan", "dairy-free"))
        if _hits(ANIMAL, ANIMAL_EXEMPT, line):
            blocked.add("vegan")
        if _hits(GLUTEN, GLUTEN_EXEMPT, line):
            blocked.add("gluten-free")
        if _hits(NUTS, NUTS_EXEMPT, line):
            blocked.add("nut-free")

        if not meat_free and _hits(re.compile(PORK), PORK_EXEMPT, line):
            found.add("pork")
            blocked.add("halal")
        if _hits(ALCOHOL, ALCOHOL_EXEMPT, line):
            found.add("alcohol")
            blocked.add("halal")
        if _hits(NOT_HALAL, NOT_HALAL_EXEMPT, line):
            blocked.add("halal")
        if not meat_free and _hits(re.compile(SHELLFISH), MEAT_EXEMPT, line):
            found.add("shellfish")

    return DietProfile(
        tags=[tag for tag in TAG_ORDER if tag not in blocked],
        contains=[item for item in CONTAINS_ORDER if item in found],
    )


def ingredient_lines(rows):
    """Lines to classify for ``RecipeIngredient`` rows.

    The source wording is used where it was kept: a matched canonical name can
    be wrong ("peanut butter" matched to a butter record), the wording cannot.
    """
    lines = []
    for row in rows:
        text = (row.raw_text or "").strip()
        if not text:
            text = f"{row.quantity_text} {row.ingredient.name}".strip()
        lines.append(text)
    return lines


DIET_UPDATE_FIELDS = (
    "is_vegetarian",
    "is_vegan",
    "is_pescatarian",
    "is_dairy_free",
    "is_gluten_free",
    "is_nut_free",
    "is_halal",
    "diet_contains",
    "allergen_codes",
    "missing_ingredients",
    "ingredients_incomplete",
    "total_mins",
    "wait_mins",
)

# How a food missing from the list reads to the rules, where its name alone
# says too little: unnamed broth is most often made from meat.
MISSING_LINES = {"broth": "meat broth"}


def apply_diet(recipe, lines):
    """Set ``recipe``'s diet fields from ``lines``; the caller saves.

    Foods that only the directions mention count as lines too. When the list
    has too many such gaps no tag is claimed at all, because the rules cannot
    vouch for ingredients nobody wrote down.
    """
    from .allergens import detect, pack
    from .models import DIET_FIELDS

    lines = list(lines)
    missing = missing_ingredients(lines, recipe.directions, recipe.name)
    recipe.missing_ingredients = missing
    recipe.ingredients_incomplete = is_incomplete(len(lines), missing)

    every_line = lines + [MISSING_LINES.get(name, name) for name in missing]
    profile = classify(every_line)
    recipe.allergen_codes = pack(detect(every_line))
    if recipe.ingredients_incomplete:
        profile.tags = []
    for tag, field_name in DIET_FIELDS.items():
        setattr(recipe, field_name, tag in profile.tags)
    recipe.diet_contains = profile.contains
    apply_timing(recipe, len(lines))
    return profile


def apply_timing(recipe, ingredient_count):
    """Set ``recipe.total_mins`` and ``wait_mins``: the source's own times
    where it gave both, otherwise an estimate from the method. Done with the
    diet fields because every importer already refreshes those."""
    from .timing import estimate

    if recipe.prep_mins is not None and recipe.cook_mins is not None:
        recipe.total_mins = recipe.prep_mins + recipe.cook_mins
        recipe.wait_mins = 0
        return
    timing = estimate(recipe.directions, ingredient_count, recipe.name)
    recipe.total_mins = timing.total_mins if timing else None
    recipe.wait_mins = timing.wait_mins if timing else None
