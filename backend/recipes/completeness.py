"""Find foods a recipe's directions use but its ingredient list leaves out.

Some imported recipes lost part of their ingredient list at the source: a
fried chicken whose only line is "1 whole chicken" while the steps whisk
buttermilk, eggs and flour. Such a list makes the finder call the recipe a
perfect match and makes the diet rules miss what is really in it.

Each food pairs a pattern looked for in the directions with a broader pattern
that accounts for it in the ingredient list, so "pour in the milk" is covered
by a line for half-and-half. The check leans towards staying quiet: salt,
pepper, water and oil are not looked for, and neither are foods that are only
a serving suggestion, a pan coating or part of a tool's name.
"""

import re

# Missing this many foods marks the list incomplete however long it is; a
# short list is also incomplete when the gaps are a large share of the recipe.
MISSING_LIMIT = 3
MISSING_SHARE = 0.3


def _words(*words):
    return re.compile(r"\b(?:" + "|".join(words) + r")\b")


_NUTS = (
    r"nuts?", r"almonds?", r"walnuts?", r"pecans?", r"cashews?", r"peanuts?",
    r"pistachios?", r"hazelnuts?", r"macadamias?",
)
_PASTA = (
    r"pasta", r"noodles?", r"spaghetti", r"macaroni", r"penne", r"linguine",
    r"fettuccine", r"lasagna", r"rigatoni", r"orzo", r"rotini", r"ziti",
    r"farfalle", r"ravioli", r"tortellini", r"vermicelli", r"ramen", r"gnocchi",
    r"shells", r"angel hair", r"cavatappi", r"fusilli", r"orecchiette",
    r"bucatini", r"tagliatelle", r"pappardelle", r"udon", r"soba", r"ditalini",
)
_CHEESE = (
    r"cheeses?", r"cheddar", r"mozzarella", r"parmesan", r"parmigiano\S*",
    r"romano", r"ricotta", r"feta", r"brie", r"gouda", r"gruyere", r"gruyère",
    r"mascarpone", r"paneer", r"provolone", r"asiago", r"monterey jack",
    r"pepper ?jack", r"colby", r"queso", r"cotija", r"velveeta\S*", r"havarti",
    r"fontina", r"swiss", r"burrata", r"manchego", r"pecorino", r"halloumi",
    r"gorgonzola", r"neufchatel", r"boursin\S*",
)

# name -> (pattern in the directions, pattern that covers it in a line)
FOODS = {
    "eggs": (
        _words(r"eggs?", r"egg (?:whites?|yolks?)", r"yolks?"),
        _words(r"eggs?", r"yolks?", r"egg whites?", r"egg substitute", r"egg ?beaters\S*",
               r"meringue", r"eggnog"),
    ),
    "flour": (
        _words(r"flour"),
        _words(r"flours?", r"baking mix", r"bisquick\S*", r"\w+ mix", r"cornstarch",
               r"masa\S*", r"semolina", r"cornmeal", r"besan"),
    ),
    "milk": (
        _words(r"milk"),
        _words(r"milks?", r"buttermilk", r"half[- ]and[- ]half", r"cream", r"creamer"),
    ),
    "buttermilk": (_words(r"buttermilk"), _words(r"buttermilk", r"milk")),
    "cream": (
        _words(r"(?:heavy|whipping|light|double|single) cream"),
        _words(r"cream", r"half[- ]and[- ]half", r"creamer", r"milk", r"whipped topping"),
    ),
    "sour cream": (
        _words(r"sour cream"),
        _words(r"sour cream", r"cream", r"cr[eè]me fra[iî]che", r"yogh?urt"),
    ),
    "cream cheese": (
        _words(r"cream cheese"),
        _words(r"cream cheese", r"neufchatel", r"cheeses?", r"mascarpone"),
    ),
    "yogurt": (_words(r"yogh?urt"), _words(r"yogh?urt", r"raita", r"tzatziki")),
    "butter": (
        _words(r"butter"),
        _words(r"butter", r"margarine", r"shortening", r"ghee", r"lard", r"spread",
               r"buttery"),
    ),
    "cheese": (_words(r"(?<!cream )cheeses?", *_CHEESE[1:]), _words(*_CHEESE)),
    "sugar": (
        _words(r"sugar"),
        _words(r"sugars?", r"sweetener", r"splenda\S*", r"stevia", r"truvia\S*", r"honey",
               r"swerve\S*", r"erythritol", r"xylitol", r"jaggery", r"sucralose"),
    ),
    "honey": (_words(r"honey"), _words(r"honey", r"agave\S*")),
    "chocolate": (
        _words(r"chocolate", r"cocoa"),
        _words(r"chocolates?", r"cocoa", r"cacao", r"brownie\S*", r"fudge",
               r"candy", r"oreo\S*", r"kisses\S*", r"nutella\S*", r"almond bark",
               r"candies", r"m&m\S*", r"devil'?s food", r"ganache"),
    ),
    "nuts": (_words(*_NUTS), _words(*_NUTS, r"pine nuts?", r"pralines?", r"trail mix", r"granola")),
    "yeast": (_words(r"yeast"), _words(r"yeast", r"sourdough", r"starter", r"dough")),
    "bread crumbs": (
        _words(r"bread ?crumbs", r"panko"),
        _words(r"crumbs?", r"breadcrumbs?", r"panko", r"bread", r"breading", r"crackers?",
               r"rolls?", r"croutons?", r"stuffing"),
    ),
    "pasta": (_words(*_PASTA[:8]), _words(*_PASTA)),
    "rice": (_words(r"rice"), _words(r"rice", r"risotto", r"arborio", r"basmati", r"jasmine")),
    "tortillas": (_words(r"tortillas?"), _words(r"tortillas?", r"wraps?", r"taco shells?")),
    "beans": (
        _words(r"beans"),
        _words(r"beans?", r"chickpeas?", r"garbanzos?", r"lentils?", r"peas", r"edamame",
               r"legumes?", r"espresso", r"coffee", r"chili"),
    ),
    "chicken": (
        _words(r"chicken"),
        _words(r"chickens?", r"hens?", r"poultry", r"drumsticks?", r"wings?", r"thighs?",
               r"fryers?", r"drumettes?", r"turkey"),
    ),
    "beef": (
        _words(r"beef"),
        _words(r"beef", r"steaks?", r"roast", r"brisket", r"chuck", r"sirloin", r"veal",
               r"hamburger", r"meat", r"meatballs?", r"short ribs", r"oxtails?", r"round",
               r"venison", r"bison", r"pastrami", r"meatloaf", r"tenderloin", r"turkey",
               r"burgers?", r"patties", r"rib-?eyes?", r"ribs?"),
    ),
    "pork": (
        _words(r"pork"),
        _words(r"pork", r"ham", r"ribs?", r"sausages?", r"bacon", r"chops?", r"tenderloins?",
               r"meat", r"prosciutto", r"hog", r"shoulder", r"butt", r"pancetta"),
    ),
    "bacon": (_words(r"bacon"), _words(r"bacon", r"pancetta", r"pork", r"prosciutto", r"lardons?")),
    "sausage": (
        _words(r"sausages?"),
        _words(r"sausages?", r"chorizo", r"andouille", r"bratwursts?", r"kielbasa", r"linguica",
               r"brats?", r"links?", r"pepperoni", r"salami", r"hot dogs?", r"frankfurters?",
               r"linguiça", r"merguez", r"wieners?", r"smokies"),
    ),
    "shrimp": (_words(r"shrimp", r"prawns?"), _words(r"shrimps?", r"prawns?", r"seafood")),
    "broth": (
        _words(r"broth", r"(?:chicken|beef|fish|turkey) stock"),
        _words(r"broth", r"stock", r"bouillon", r"consomm[eé]", r"soup", r"soup base", r"base",
               r"dashi", r"bones?", r"giblets", r"clam juice", r"neck"),
    ),
    "onion": (
        _words(r"onions?"),
        _words(r"onions?", r"shallots?", r"scallions?", r"leeks?", r"chives?", r"mirepoix",
               r"soup mix", r"vegetables", r"pico de gallo"),
    ),
    "garlic": (_words(r"garlic"), _words(r"garlic\w*", r"aioli")),
    "ginger": (_words(r"ginger"), _words(r"ginger\w*", r"gingersnaps?")),
    "tomatoes": (
        _words(r"tomato(?:es)?"),
        _words(r"tomato(?:es)?", r"salsa", r"marinara", r"ketchup", r"tomatillos?", r"ro-?tel\S*",
               r"rotel\S*", r"passata", r"(?:pasta|spaghetti|pizza) sauce", r"pico de gallo"),
    ),
    "potatoes": (
        _words(r"potato(?:es)?"),
        _words(r"potato(?:es)?", r"yams?", r"hash browns?", r"fries", r"tater\S*", r"spuds?",
               r"russets?", r"yukon"),
    ),
    "carrots": (
        _words(r"carrots?"), _words(r"carrots?", r"vegetables", r"mirepoix", r"coleslaw mix")
    ),
    "celery": (_words(r"celery"), _words(r"celery", r"mirepoix", r"vegetables")),
    "mushrooms": (
        _words(r"mushrooms?"),
        _words(r"mushrooms?", r"portobellos?", r"shiitakes?", r"creminis?", r"chanterelles?",
               r"morels?", r"portabellas?", r"portobello\w*", r"porcini"),
    ),
    "spinach": (_words(r"spinach"), _words(r"spinach", r"greens")),
    "lemon": (_words(r"lemons?"), _words(r"lemons?", r"lemonade", r"limoncello", r"citrus", r"limes?")),
    "lime": (_words(r"limes?"), _words(r"limes?", r"lemons?", r"limeade", r"citrus", r"margarita\S*")),
    "apples": (_words(r"apples"), _words(r"apples?", r"applesauce", r"granny smith")),
    "bananas": (_words(r"bananas?"), _words(r"bananas?", r"plantains?")),
    "vinegar": (_words(r"vinegar"), _words(r"vinegar", r"vinaigrette", r"dressing")),
    "soy sauce": (
        _words(r"soy sauce"),
        _words(r"soy sauce", r"soy", r"soya", r"tamari", r"aminos", r"teriyaki", r"shoyu", r"ponzu"),
    ),
    "mustard": (_words(r"mustard"), _words(r"mustard", r"dijon\S*")),
    "mayonnaise": (
        _words(r"mayonnaise", r"mayo"),
        _words(r"mayonnaise", r"mayo", r"miracle whip\S*", r"salad dressing", r"dressing",
               r"aioli"),
    ),
    "hot sauce": (
        _words(r"hot sauce"),
        _words(r"hot sauce", r"sauce", r"hot pepper sauce", r"tabasco\S*", r"sriracha\S*",
               r"buffalo\S*", r"frank'?s\S*"),
    ),
    "wine": (
        _words(r"(?:red|white|dry|rice|cooking) wine", r"wine"),
        _words(r"wine", r"sherry", r"marsala", r"vermouth", r"burgundy", r"champagne", r"port",
               r"prosecco", r"merlot", r"cabernet\S*", r"chardonnay", r"pinot\S*", r"chianti",
               r"zinfandel", r"sauvignon", r"sake", r"mirin", r"riesling", r"madeira",
               r"shaoxing"),
    ),
    # Spirits and beer the steps pour in. A list that lost the line would
    # otherwise let a bourbon cocktail pass as alcohol-free (and halal).
    "spirits": (
        _words(r"bourbon(?! vanilla)", r"whiske?y", r"scotch(?! bonnet| eggs?)", r"rum(?! extract| flavou?r)",
               r"vodka", r"gin", r"tequila", r"mezcal", r"brandy", r"cognac", r"liqueurs?",
               r"schnapps", r"amaretto(?! cookies?)", r"kahlua", r"triple sec", r"cointreau",
               r"grand marnier", r"limoncello", r"irish cream", r"bitters"),
        _words(r"bourbon", r"whiske?y", r"scotch", r"rum", r"vodka", r"gin", r"tequila",
               r"mezcal", r"brandy", r"cognac", r"liqueurs?", r"schnapps", r"amaretto",
               r"kahlua", r"triple sec", r"cointreau", r"grand marnier", r"limoncello",
               r"irish cream", r"bitters", r"spirits?", r"liquor", r"alcohol", r"\w+ extract"),
    ),
    "beer": (
        _words(r"(?<!root )(?<!ginger )(?<!non-alcoholic )(?<!foamy )beers?", r"lager", r"stout"),
        _words(r"beers?", r"ales?", r"lager", r"stout", r"pilsner", r"ipa"),
    ),
    "cinnamon": (
        _words(r"cinnamon"),
        _words(r"cinnamon", r"pumpkin pie spice", r"apple pie spice", r"spice", r"five[- ]spice"),
    ),
    "cumin": (_words(r"cumin"), _words(r"cumin", r"taco seasoning\S*", r"chili\S*", r"seasoning")),
    "chili powder": (_words(r"chili powder"), _words(r"chil[ei]\S*", r"taco seasoning\S*", r"cayenne")),
    "vanilla": (_words(r"vanilla"), _words(r"vanilla", r"extract")),
    "baking powder": (
        _words(r"baking powder"), _words(r"baking powder", r"self-rising flour", r"\w+ mix")
    ),
    "baking soda": (_words(r"baking soda"), _words(r"baking soda", r"bicarbonate\S*", r"soda")),
}

# Text in which a food word is not an ingredient being used.
IGNORED = re.compile(
    "|".join(
        (
            # Serving suggestions run to the end of their clause.
            r"\b(?:serve|serving|served|enjoy|great|goes well|pairs? well|accompan\w+|"
            r"delicious)\b[^.;!]*?\b(?:with|over|on|alongside|atop)\b[^.;!]*",
            r"\b(?:if desired|if using|if you like|optional(?:ly)?|substitut\w+|instead of|"
            r"such as|in place of|as desired|to taste)\b[^.;!]*",
            # Greasing and dusting a pan or a work surface.
            # The verb must be followed by the thing being coated, so "flour the
            # dish" is ignored but "mix flour and salt in a dish" is not.
            r"\b(?:butter|grease|flour|dust|coat|brush|spray|line|rub|oil)"
            r"(?: and (?:flour|butter|sugar|line|dust))?"
            r" (?:an?|the|your|one|two|each|both|bottoms?|sides|insides?|\d\S*)\b"
            r"(?:(?!\bwith\b)[^.;,!]){0,60}?"
            r"\b(?:pans?|dish(?:es)?|skillet|sheets?|tins?|ramekins?|molds?|cups|surface|board|"
            r"casserole|griddle|foil|basket|grates?|bowl|hands|fingers|pin|waffle iron|crock|"
            r"slow cooker|countertop|counter|plates?|paper)\b"
            r"(?: (?:well |lightly |generously )?with (?:\w+ )?(?:butter|flour|sugar|cocoa(?: powder)?))?"
            r"(?: and (?:butter|flour|sugar)\b)?",
            r"\b(?:lightly )?(?:floured|buttered|sugared)\b",
            r"\bflour(?: your)? (?:hands|fingers)\b",
            # Tools, sizes and looks.
            r"\b(?:rice cookers?|egg (?:rings?|slicers?|noodles?|rolls?|beaters?|cartons?)|"
            r"potato (?:mashers?|ricers?|starch|chips)|garlic press|butter kni(?:fe|ves)|"
            r"lemon (?:juicer|zester|squeezer)|cheese ?cloth|pasta (?:machine|pot|maker|cooker|"
            r"water|insert)|noodle setting|yeast setting|tortilla (?:press|warmer|chips)|"
            r"bread machine|chicken[- ]fried|egg[- ]sized?|meat thermometer)\b",
            r"\b(?:\w+[- ](?:sized?|shaped?|like|colou?red)|lemon colou?r|pie weights[^.;!]*|"
            r"dried beans|potato peeler|wine bottle|(?:favorite|desired) pasta|"
            r"cauliflower rice|flour tortillas?|ginger[- ](?:\w+ )?dressing|"
            r"strain(?:ed)? (?:the )?broth|water or broth|broth or water|vegetable (?:broth|stock))\b",
            r"\b(?:size of|consistency of|resembl\w+|looks? like|like an?|thickness of)\b"
            r"[^.,;!]*",
            # Compounds that are some other food.
            r"\b(?:coconut|almond|soy|oat|rice|condensed|evaporated|cashew)[- ]milk\b",
            r"\b(?:peanut|almond|apple|cashew|nut|cocoa|body|cookie)[- ]butter\b",
            r"\bbutter(?:nut|scotch|y)?[- ](?:squash|beans?|lettuce|chips|crackers?|flavored)\b",
            r"\b(?:cream of|sweet)[- ]potato(?:es)?\b",
            r"\b(?:cheesecake|milk ?shakes?|milk chocolate|white chocolate|egg wash|eggshells?|"
            r"egg ?plants?|lemon ?grass|ginger ?bread|ginger ale|rice (?:vinegar|paper|wine vinegar|"
            r"noodles?|flour)|wine (?:vinegar|glass(?:es)?)|green beans|vanilla beans?|"
            r"coffee beans|chocolate (?:chips?|curls|shavings)|honey ?comb|lime ?stone|"
            r"bean sprouts|jelly beans|chicken (?:broth|stock|bouillon|base|soup)|"
            r"beef (?:broth|stock|bouillon|base)|onion (?:powder|soup)|tomato (?:paste|sauce|"
            r"soup|juice|puree)|celery (?:salt|seeds?)|mustard (?:seeds?|greens|powder)|"
            r"potato starch|apple cider|bacon (?:grease|drippings|fat|bits))\b",
            r"\b(?:sugar|dairy|egg|gluten|nut|flour|yeast)[- ](?:free|snap peas?)\b",
            r"\b(?:without|no|not|avoid|omit|don't)\b[^.,;!]*",
            # The cook's drink, not the recipe's: "drink one beer, then flip".
            r"\bdrink(?:s|ing)? (?:a |one |another |the )?beers?\b",
        )
    )
)
# Foods a recipe can be making: "flip the tortilla" in Corn Tortillas.
MADE = {"pasta", "tortillas", "sausage", "yogurt"}
# "Broth" as a stand-in for "chicken broth" must survive IGNORED.
BROTH = re.compile(r"\b(?:chicken|beef) (broth|stock)\b")
NOTES = re.compile(r"^(?:[\w' ]{0,20}notes?|tips?|editor'?s note|variations?)\s*:", re.I)


def _clean(text):
    return " ".join(str(text or "").lower().replace("’", "'").split())


def missing_ingredients(lines, directions, title=""):
    """Foods ``directions`` use that no ingredient line accounts for.

    ``title`` excuses foods the recipe itself makes, such as tortillas.
    Returns names from :data:`FOODS` in table order. A recipe without lines or
    directions returns nothing: there is no list, or nothing to check it with.
    """
    listed = " | ".join(_clean(line) for line in lines if line)
    if not listed or not directions:
        return []
    steps = []
    for step in str(directions).splitlines():
        # Cook's notes talk about variations, not about this recipe's list.
        if NOTES.match(step.strip()):
            break
        step = _clean(step)
        steps.append(IGNORED.sub(" ", BROTH.sub(r"\1", step)))
    text = " . ".join(steps)
    title = _clean(title)
    return [
        name
        for name, (mention, cover) in FOODS.items()
        if mention.search(text)
        and not cover.search(listed)
        and not (name in MADE and cover.search(title))
    ]


def is_incomplete(line_count, missing):
    """Whether ``missing`` is a big enough gap to distrust the whole list."""
    count = len(missing)
    if count >= MISSING_LIMIT:
        return True
    # One stray mention is weak evidence except against a one-line list.
    if count < 2 and line_count > 1:
        return False
    return bool(count) and count / (count + line_count) >= MISSING_SHARE
