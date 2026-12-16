"""Estimate which of the 14 major allergens a recipe contains.

The 14 are the allergens UK and EU food law makes businesses declare: celery,
cereals containing gluten, crustaceans, eggs, fish, lupin, milk, molluscs,
mustard, peanuts, sesame, soya, sulphites and tree nuts.

Like the diet tags this reads the ingredient lines (and the foods only the
method names), so it is an estimate: a bottled sauce or a cake mix is not
looked inside, and the recipe page tells people to check product labels.
Unlike a diet tag, an allergen is a warning, so the rules lean towards
naming one: "nuts" counts as tree nuts, "fish sauce" as fish.
"""

import re

from .diet import (
    ANIMAL_EXEMPT,
    DAIRY,
    DAIRY_EXEMPT,
    FISH,
    GLUTEN,
    GLUTEN_EXEMPT,
    MEAT_EXEMPT,
)


def _words(*words):
    return re.compile(r"\b(?:" + "|".join(words) + r")\b")


NOTHING = re.compile(r"(?!)")

# code -> (label, pattern, exemptions removed from the line first)
ALLERGENS = {
    "celery": (
        "Celery",
        _words(r"celery", r"celeriac", r"mirepoix", r"celery (?:salt|seeds?|soup)"),
        NOTHING,
    ),
    "gluten": ("Gluten", GLUTEN, GLUTEN_EXEMPT),
    "crustaceans": (
        "Crustaceans",
        _words(
            r"shrimps?", r"prawns?", r"crabs?", r"crabmeat", r"lobsters?",
            r"craw(?:fish|dads?)", r"crayfish", r"langoustines?", r"krill",
            r"shrimp paste", r"surimi", r"imitation crab",
        ),
        NOTHING,
    ),
    "eggs": (
        "Eggs",
        _words(
            r"eggs?", r"egg (?:whites?|yolks?)", r"yolks?", r"mayonnaise", r"mayo",
            r"meringue", r"aioli", r"eggnog", r"egg noodles", r"hollandaise",
        ),
        ANIMAL_EXEMPT,
    ),
    "fish": (
        "Fish",
        re.compile(
            FISH + r"|" + _words(
                r"fish sauce", r"anchovy paste", r"caesar dressing", r"bonito",
                r"dashi", r"haddock", r"pollock", r"sole", r"bass", r"herring",
                r"perch", r"pike", r"carp", r"flounder", r"grouper", r"monkfish",
                r"sea bream", r"whitefish", r"lox", r"tilapia",
            ).pattern
        ),
        re.compile(MEAT_EXEMPT.pattern + r"|\bsole(?:ly)? (?:source|purpose)\b|\bbass(?:o|et)\b|\bdashi kombu\b"),
    ),
    "lupin": ("Lupin", _words(r"lupin[ei]?s?", r"lupini(?: beans)?", r"lupin flour"), NOTHING),
    "milk": ("Milk", DAIRY, DAIRY_EXEMPT),
    "molluscs": (
        "Molluscs",
        _words(
            r"clams?", r"mussels?", r"oysters?", r"oyster sauce", r"scallops?",
            r"squid", r"calamari", r"octopus", r"snails?", r"escargots?",
            r"cuttlefish", r"abalone", r"whelks?", r"cockles?", r"periwinkles?",
        ),
        re.compile(r"\b(?:oyster (?:mushrooms?|crackers?)|sea scallops? of (?:veal|pork))\b"),
    ),
    "mustard": (
        "Mustard",
        _words(r"mustard", r"mustard (?:seeds?|powder|greens)", r"dijon\S*", r"honey mustard"),
        NOTHING,
    ),
    "peanuts": (
        "Peanuts",
        _words(r"peanuts?", r"peanut butter", r"peanut oil", r"groundnuts?", r"satay"),
        re.compile(r"\bpeanut[- ]free[^,;]*"),
    ),
    "sesame": (
        "Sesame",
        _words(r"sesame", r"sesame (?:seeds?|oil)", r"tahini", r"halva", r"halvah",
               r"hummus", r"gomasio", r"za'?atar", r"furikake"),
        NOTHING,
    ),
    "soya": (
        "Soya",
        _words(
            r"soy", r"soya", r"soybeans?", r"soy sauce", r"tofu", r"tempeh",
            r"edamame", r"miso", r"tamari", r"shoyu", r"teriyaki", r"hoisin",
            r"soy (?:milk|yogh?urt|lecithin|protein)", r"natto", r"textured vegetable protein",
        ),
        # Fully refined soybean oil is exempt from labelling.
        re.compile(r"\bsoy(?:bean)? oil\b"),
    ),
    "sulphites": (
        "Sulphites",
        _words(
            r"wine", r"sherry", r"port", r"vermouth", r"marsala", r"madeira",
            r"champagne", r"prosecco", r"beer", r"hard cider", r"wine vinegar",
            r"balsamic", r"dried apricots?", r"dried fruits?", r"sultanas?",
            r"golden raisins", r"sulfites?", r"sulphites?",
            r"maraschino cherr(?:y|ies)", r"sauerkraut",
        ),
        re.compile(r"\b(?:non-?alcoholic[^,;]*|portobello|portabella|ginger ale|root beer)\b"),
    ),
    "tree-nuts": (
        "Tree nuts",
        _words(
            r"almonds?", r"walnuts?", r"pecans?", r"cashews?", r"pistachios?",
            r"hazelnuts?", r"filberts?", r"macadamias?", r"brazil nuts?", r"nuts?",
            r"mixed nuts", r"praline", r"marzipan", r"nutella", r"gianduja",
            r"frangipane", r"almond (?:extract|milk|flour|butter|paste)", r"amaretti",
            r"nut butter", r"pesto", r"walnut oil", r"hazelnut spread",
        ),
        re.compile(
            r"\b(?:nut[- ]free[^,;]*|tree[- ]nut[- ]free[^,;]*|nutmeg|butternut\w*|"
            r"coconuts?|coconut \w+|peanuts?|peanut \w+|doughnuts?|donuts?|"
            r"pine nuts?|chestnuts? mushrooms?|water chestnuts?|tiger nuts?|nutritional yeast)\b"
        ),
    ),
}

ALLERGEN_ORDER = tuple(ALLERGENS)
ALLERGEN_LABELS = {code: label for code, (label, _, _) in ALLERGENS.items()}


def detect(lines):
    """The allergen codes ``lines`` name, in :data:`ALLERGEN_ORDER`."""
    found = set()
    for line in lines:
        text = " ".join(str(line or "").lower().replace("’", "'").split())
        if not text:
            continue
        for code, (_, pattern, exempt) in ALLERGENS.items():
            if code not in found and pattern.search(exempt.sub(" ", text)):
                found.add(code)
    return [code for code in ALLERGEN_ORDER if code in found]


def pack(codes):
    """Codes as stored: ",eggs,milk," so one code is a substring test."""
    return f",{','.join(codes)}," if codes else ""


def unpack(stored):
    return [code for code in str(stored or "").split(",") if code]
