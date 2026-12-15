"""Cuisine taxonomy for imported recipe collections.

A recipe has two independent descriptors: ``category`` records which corpus
it came from (Classic or Modern), and ``cuisine`` records what kind of cooking
it is. Keeping them separate means a modern Spanish recipe and a historical
American one can both be filtered without pretending the source years are
comparable.

The Public Domain Recipes source tags dishes inconsistently (``Spanish`` and
``spanish``, ``Asian`` and ``asian``), so tags are lowercased and mapped
through an ordered table. More specific tags win over broader ones: a dish
tagged both ``indian`` and ``asian`` is South Asian, not East Asian.
"""

import re

# Specific regional tags first; broad fallbacks last. The first tag found in a
# recipe's tag list determines its cuisine.
CUISINE_TAGS = (
    # East and South Asia before the generic "asian".
    ("chinese", "east-asian"),
    ("japanese", "east-asian"),
    ("korean", "east-asian"),
    ("taiwanese", "east-asian"),
    ("indian", "south-asian"),
    ("pakistani", "south-asian"),
    ("bangladeshi", "south-asian"),
    ("sri lankan", "south-asian"),
    ("sri-lankan", "south-asian"),
    ("nepali", "south-asian"),
    ("thai", "southeast-asian"),
    ("vietnamese", "southeast-asian"),
    ("filipino", "southeast-asian"),
    ("indonesian", "southeast-asian"),
    ("malaysian", "southeast-asian"),
    ("singaporean", "southeast-asian"),
    ("burmese", "southeast-asian"),
    ("cambodian", "southeast-asian"),
    ("laotian", "southeast-asian"),
    ("asian", "east-asian"),
    # Europe.
    ("italian", "italian"),
    ("french", "french"),
    ("spanish", "spanish"),
    ("portuguese", "portuguese"),
    ("greek", "greek"),
    ("english", "british"),
    ("british", "british"),
    ("scottish", "british"),
    ("welsh", "british"),
    ("irish", "irish"),
    ("german", "german"),
    ("austrian", "austrian"),
    ("swiss", "swiss"),
    ("dutch", "dutch"),
    ("belgian", "belgian"),
    ("swedish", "nordic"),
    ("norwegian", "nordic"),
    ("danish", "nordic"),
    ("finnish", "nordic"),
    ("icelandic", "nordic"),
    ("russian", "eastern-european"),
    ("ukrainian", "eastern-european"),
    ("polish", "eastern-european"),
    ("czech", "eastern-european"),
    ("slovak", "eastern-european"),
    ("hungarian", "eastern-european"),
    ("romanian", "eastern-european"),
    ("bulgarian", "eastern-european"),
    ("serbian", "eastern-european"),
    ("croatian", "eastern-european"),
    ("balkan", "eastern-european"),
    # Middle East, Africa, Central Asia.
    ("turkish", "middle-eastern"),
    ("lebanese", "middle-eastern"),
    ("israeli", "middle-eastern"),
    ("persian", "middle-eastern"),
    ("iranian", "middle-eastern"),
    ("arab", "middle-eastern"),
    ("moroccan", "african"),
    ("ethiopian", "african"),
    ("nigerian", "african"),
    ("south african", "african"),
    ("egyptian", "african"),
    ("african", "african"),
    ("georgian", "central-asian"),
    ("uzbek", "central-asian"),
    ("kazakh", "central-asian"),
    ("afghan", "central-asian"),
    # The Americas and Oceania.
    ("mexican", "mexican"),
    ("tex-mex", "mexican"),
    ("brazilian", "latin-american"),
    ("peruvian", "latin-american"),
    ("argentinian", "latin-american"),
    ("colombian", "latin-american"),
    ("chilean", "latin-american"),
    ("cuban", "caribbean"),
    ("jamaican", "caribbean"),
    ("puerto rican", "caribbean"),
    ("haitian", "caribbean"),
    ("caribbean", "caribbean"),
    ("cajun", "american"),
    ("creole", "american"),
    ("southern", "american"),
    ("pennsylvania", "american"),
    ("american", "american"),
    ("australian", "oceania"),
    ("new zealand", "oceania"),
    ("pacific", "oceania"),
    # Broad culinary traditions.
    ("mediterranean", "mediterranean"),
    ("global", "global"),
    ("hawaiian", "american"),
    ("jewish", "jewish"),
)

CUISINE_LABELS = {
    "italian": "Italian",
    "french": "French",
    "spanish": "Spanish",
    "portuguese": "Portuguese",
    "greek": "Greek",
    "british": "British",
    "irish": "Irish",
    "german": "German",
    "austrian": "Austrian",
    "swiss": "Swiss",
    "dutch": "Dutch",
    "belgian": "Belgian",
    "nordic": "Nordic",
    "eastern-european": "Eastern European",
    "middle-eastern": "Middle Eastern",
    "african": "African",
    "east-asian": "East Asian",
    "south-asian": "South Asian",
    "southeast-asian": "Southeast Asian",
    "central-asian": "Central Asian",
    "mexican": "Mexican",
    "latin-american": "Latin American",
    "caribbean": "Caribbean",
    "american": "American",
    "mediterranean": "Mediterranean",
    "oceania": "Oceania",
    "jewish": "Jewish",
    "global": "Global",
}


def normalize_tags(tags):
    return [str(tag).strip().casefold() for tag in tags or [] if str(tag).strip()]


def cuisine_for_tags(tags):
    """Return the cuisine slug for a recipe's tags, or ``""`` when unknown."""
    normalized = set(normalize_tags(tags))
    for tag, cuisine in CUISINE_TAGS:
        if tag in normalized:
            return cuisine
    return ""


def cuisine_label(slug):
    return CUISINE_LABELS.get(slug, str(slug or "").replace("-", " ").title())


# Category names that use a cuisine word for a dish, not a cuisine.
NOT_A_CUISINE = re.compile(
    r"\b(?:french (?:toast|fries|onion|bread|dressing|silk)|german chocolate|"
    r"swiss (?:chard|rolls?|steak|cheese)|mediterranean diet|english muffins?|"
    r"danish(?:es)?$|italian (?:dressing|seasoning|sausage)|spanish rice|"
    r"irish cream|american cheese|swedish meatballs|dutch ovens?|dutch bab(?:y|ies)|"
    # Swiss cheese and Swiss meringue; Danish pastries; Pennsylvania Dutch
    # (American) keeps its "pennsylvania".
    r"(?:and|&|mushroom|crab|bacon|ham|turkey|chicken|corned beef)[- ]swiss|"
    r"swiss (?:dip|burgers?|bites|meatloaf|quiche|meringue|smash|sliders?|sandwich(?:es)?|melts?|"
    r"bake|casserole|pie|roll-ups?)|"
    r"danish (?:pastr(?:y|ies)|dream cake|bars?|coffee ?cake|braid|rolls?)|(?:apple|cheese|cherry) danish|"
    r"(?<=pennsylvania )dutch)\b"
)


def cuisine_for_categories(categories):
    """The cuisine a recipe's category names state, or ``""``.

    For collections filed under names like "Mexican Main Dishes" or "Chinese
    Pork Main Dishes". The cuisine word must stand on its own, and names that
    only borrow one for a dish ("French Toast", "German Chocolate Cake") are
    ignored. When names disagree, the table's order decides, as in
    :func:`cuisine_for_tags`.
    """
    text = [
        NOT_A_CUISINE.sub(" ", name)
        for name in normalize_tags(categories)
    ]
    for tag, cuisine in CUISINE_TAGS:
        pattern = re.compile(rf"\b{re.escape(tag)}\b")
        if any(pattern.search(name) for name in text):
            return cuisine
    return ""


# Dishes that belong to one cuisine, for recipes filed under none. Words that
# travel ("curry", "dumplings", "kebab", "fried rice", "adobo") are left out:
# a miss leaves a recipe unfiled, a wrong guess files it in the wrong place.
DISH_CUISINES = (
    ("southeast-asian", r"pad thai|pad see ew|satay|ph[oở]|banh mi|tom (?:yum|kha)|larb|lumpia|"
     r"pancit|nasi goreng|rendang|laksa|thai (?:red|green|yellow) curry|massaman"),
    ("south-asian", r"tikka|masala|biryani|korma|vindaloo|tandoori|naan|dh?aa?l|samosas?|chana|"
     r"paneer|saag|aloo|raita|pakoras?|chapatis?|rogan josh|palak|gulab jamun|lassi"),
    ("east-asian", r"teriyaki|sushi|ramen|miso|tempura|yakitori|katsu|udon|soba|gyoza|bulgogi|"
     r"bibimbap|kimchi|japchae|gochujang|lo mein|chow mein|kung pao|general tso'?s?|wontons?|"
     r"egg foo young|mapo|char siu|mu shu|moo shu|sesame chicken|orange chicken|okonomiyaki|onigiri"),
    ("middle-eastern", r"hummus|falafel|shawarma|tabb?ouleh|baba (?:ganoush|ghanoush)|fattoush|"
     r"shakshuka|za'?atar|kofta|kibbeh|labneh|muhammara|mujadara"),
    ("greek", r"moussaka|spanakopita|tzatziki|souvlaki|gyros?|pastitsio|avgolemono|dolmades|"
     r"baklava|horiatiki"),
    ("italian", r"risotto|lasagnas?|lasagne|carbonara|bolognese|tiramisu|bruschetta|gnocchi|"
     r"focaccia|panna cotta|minestrone|osso buco|piccata|cacciatore|parmigiana|ravioli|"
     r"cannoli|biscotti|arancini|polenta|calzones?|cioppino|saltimbocca|caprese|pesto|"
     r"alfredo|marsala|ciabatta|panzanella|ribollita|zabaglione|affogato|limoncello|"
     r"amaretti|scampi|pasta e fagioli|fettuccine|linguine|orecchiette|ziti|manicotti|tortellini"),
    ("french", r"ratatouille|quiches?|coq au vin|bouillabaisse|cr[eê]pes?|croissants?|"
     r"bourguignon|souffl[eé]s?|cassoulet|madeleines|[eé]clairs?|cr[eè]me br[uû]l[eé]e|"
     r"profiteroles|ni[cç]oise|vichyssoise|gratin dauphinois|tarte tatin|clafoutis|"
     r"croque (?:monsieur|madame)|beurre blanc|pot de cr[eè]me|financiers"),
    ("spanish", r"paella|gazpacho|patatas bravas|tortilla espa[nñ]ola|romesco|crema catalana|"
     r"chorizo y|pisto"),
    ("mexican", r"tacos?|enchiladas?|burritos?|quesadillas?|fajitas?|tamales?|salsa|guacamole|"
     r"pozole|carnitas|chilaquiles|elote|tostadas?|mole|horchata|carne asada|al pastor|"
     r"barbacoa|birria|sopes|flautas|taquitos|chimichangas?|queso fundido|pico de gallo|"
     r"tres leches|menudo|nachos"),
    ("jewish", r"challah|latkes?|matzo|matzah|kugel|babka|rugelach|hamantaschen|knishes|"
     r"blintzes|gefilte"),
    ("british", r"shepherd'?s pie|cottage pie|scones?|bangers|yorkshire pudding|toad in the hole|"
     r"trifle|crumpets|fish and chips|cornish pasty|sticky toffee|rarebit|bubble and squeak|"
     r"eton mess|spotted dick|scotch eggs?|bakewell|treacle tart|kedgeree"),
    ("irish", r"soda bread|colcannon|boxty|champ"),
    ("german", r"schnitzel|sauerbraten|sp[aä]etzle|spatzle|bratwurst|kuchen|stollen|"
     r"rouladen|black forest|lebkuchen|bienenstich"),
    ("austrian", r"strudel|sachertorte|linzer"),
    ("eastern-european", r"pierogi|pierogies|borscht|goulash|stroganoff|blini|blintz|"
     r"paprikash|kolaches?|golabki|halushki|pelmeni|syrniki|chicken kiev|kielbasa"),
    ("caribbean", r"jerk|mofongo|ropa vieja|picadillo|tostones|pernil|callaloo|"
     r"rice and peas|arroz con gandules"),
    ("latin-american", r"empanadas?|feijoada|chimichurri|ceviche|arepas?|pupusas?|"
     r"lomo saltado|p[aã]o de queijo|brigadeiros?|alfajores|dulce de leche|arroz con pollo"),
    ("african", r"tagine|jollof|injera|bobotie|bunny chow|suya|chakalaka|shakshouka|harira|"
     r"berbere|doro wat|piri piri|peri peri"),
    ("nordic", r"lefse|gravlax|aebleskiver|kringle|krumkake|lutefisk|smorrebrod"),
)
DISH_PATTERNS = tuple(
    (cuisine, re.compile(rf"\b(?:{words})\b")) for cuisine, words in DISH_CUISINES
)


def cuisine_for_title(name):
    """A guess at a recipe's cuisine from its name, or ``""``.

    A cuisine word in the name ("Mexican Lasagna") wins; otherwise the first
    dish in :data:`DISH_CUISINES` order that the name mentions.
    """
    title = str(name or "").casefold()
    cuisine = cuisine_for_categories([title])
    if cuisine:
        return cuisine
    for cuisine, pattern in DISH_PATTERNS:
        if pattern.search(title):
            return cuisine
    return ""
