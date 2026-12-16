"""Recipe names without decorative quotation marks.

Card titles quote all sorts of things, in double or single quotes: a nickname ("Black Magic" Chocolate
Chip Cookies), a style ("Cheeseburger" Quesadillas) or a dish made to look
like another (Cauliflower "Rice"). Read as a list they are noise, and they
sort every quoted name to the top. Two kinds keep their quotes:

* puns and coined words, where the quotes are the joke ("Spa"ctacular
  Frozen Grapes, "Grate" Apple Crisp, Chocolate "I Scream" Cookies);
* meat or fish a meat-free dish only imitates ("Fish" and Chips, Vegan
  "Beef" Broth), where dropping the quotes would claim the dish has it.
"""

import re

KEEP_QUOTED = frozenset({
    # puns and coined words
    "spa", "egg not", "grate", "oh fuddgge", "tree's a crowd", "i scream",
    "you must be nuts!", "tadpole in the hole", "granolameal", "crancrack",
    "pretty much a piece of heaven", "tea", "busketti", "s",
    # "mac 'n' cheese": the apostrophes stand for missing letters
    "n",
    # imitation meat and fish
    "fish", "chicken", "chicken tenders", "pork", "beef", "tuna",
})

QUOTED = re.compile(r'["“”]([^"“”]+)["“”]')
# Single quotes double as apostrophes ('Nuff Said, Mom's), so a pair counts
# only when it opens before a word and closes after one, with no letter
# outside either mark.
SINGLE_QUOTED = re.compile(r"(?<!\w)['‘]([^'‘’]*?[^\s'‘’])['’](?!\w)")


def unquote_name(name):
    """``name`` with quotation marks dropped, except around puns and
    imitation meat (see the module notes)."""
    def drop(match):
        inner = match.group(1)
        return match.group(0) if inner.strip().casefold() in KEEP_QUOTED else inner

    text = QUOTED.sub(drop, str(name or ""))
    text = SINGLE_QUOTED.sub(drop, text)
    return " ".join(text.split())
