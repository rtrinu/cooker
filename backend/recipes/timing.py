"""Estimate how long a recipe takes from its method.

None of the imported recipes carry times of their own, so the total is built
from what the method says: every stated duration ("bake 25 to 30 minutes",
"chill 2 hours", "overnight") is added up, taking the longer end of a range,
and an allowance for hands-on work is added on top: a few minutes to get
going, a little per ingredient for measuring and chopping, and a few minutes
for each step that gives no time ("brown the onions").

Durations in a clause about waiting (chilling, rising, marinating, cooling)
are also counted as waiting time, so a cheesecake can read "about 5 hr,
including 4 hr waiting". Steps that happen at the same time ("while the pasta
cooks...") are added as if they did not, which leans the estimate long.
"""

import re
from dataclasses import dataclass

_NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "twelve": 12,
    "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "forty-five": 45,
    "sixty": 60, "half an": 0.5, "half a": 0.5,
}
_FRACTIONS = {"½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3}

_NUM = (
    r"(?:\d+(?:\.\d+)?(?:\s+\d/\d)?|\d+\s*[½¼¾⅓⅔]|\d/\d|[½¼¾⅓⅔]|"
    + "|".join(sorted((re.escape(w) for w in _NUMBER_WORDS), key=len, reverse=True))
    + r")"
)
_UNIT = r"(?P<unit>seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\b"
DURATION = re.compile(
    rf"\b(?P<low>{_NUM})(?:\s*(?:to|-|–|or)\s*(?P<high>{_NUM}))?(?:-|\s+)(?:more\s+|additional\s+|extra\s+)?{_UNIT}"
    r"(?P<per>\s+(?:per|on each|each) side)?",
    re.IGNORECASE,
)
OVERNIGHT = re.compile(r"\bovernight\b", re.IGNORECASE)

# Clauses whose durations are not time the recipe takes.
NOT_TIME = re.compile(
    r"\b(?:up to|within|keeps?|will keep|lasts?|stores?|stored|storage|"
    r"for best results|at least \d+ (?:days?|weeks?)|weeks?|months?|ahead|in advance|"
    r"make[- ]ahead|leftovers?)\b",
    re.IGNORECASE,
)
# Clauses whose durations are waiting rather than working.
WAITING = re.compile(
    r"\b(?:chill\w*|refrigerat\w*|fridge|freez\w*|rise|rises|rising|rest|rests|resting|"
    r"marinat\w*|soak\w*|stand|stands|standing|cool\w*|set aside|let (?:it )?sit|sit|"
    r"proof\w*|ferment\w*|steep\w*|infus\w*|overnight|set up|firm up|thaw\w*)\b",
    re.IGNORECASE,
)
# "stirring every 5 minutes": an interval, not a duration.
INTERVAL = re.compile(r"\b(?:every|each)\s+$", re.IGNORECASE)
CLAUSE = re.compile(r"[.;!?]\s+|\n")

# Work a method rarely times but that takes a while: each step that does it
# gets LABOUR_MINS more, once.
LABOUR = re.compile(
    r"\b(?:knead\w*|roll (?:out|up|into)|shape|form into|fill each|stuff each|"
    r"repeat with|in batches|thread|skewer|assemble|pipe|peel and|dice|mince|julienne)\b",
    re.IGNORECASE,
)
LABOUR_MINS = 5

SETUP_MINS = 5
PER_INGREDIENT_MINS = 1
PER_UNTIMED_STEP_MINS = 3
OVERNIGHT_MINS = 8 * 60
LONGEST_MINS = 3 * 24 * 60


@dataclass(frozen=True)
class Timing:
    total_mins: int
    wait_mins: int


def _number(text):
    text = text.strip().lower()
    if text in _NUMBER_WORDS:
        return _NUMBER_WORDS[text]
    total = 0.0
    for part in text.split():
        for char, value in _FRACTIONS.items():
            if char in part:
                total += value
                part = part.replace(char, "")
        if not part:
            continue
        if "/" in part:
            top, bottom = part.split("/", 1)
            total += float(top) / float(bottom)
        else:
            total += float(part)
    return total


def _minutes(match):
    value = _number(match["high"] or match["low"])
    unit = match["unit"].lower()
    if unit.startswith("sec"):
        value /= 60
    elif unit.startswith(("hour", "hr")):
        value *= 60
    elif unit.startswith("day"):
        value *= 24 * 60
    if match["per"]:
        value *= 2
    return value


def _title_mins(title):
    match = DURATION.search(str(title or ""))
    return _minutes(match) if match else None


def _round(mins):
    """To the nearest 5 minutes under an hour, the nearest 15 above."""
    step = 5 if mins < 60 else 15
    return max(step, int(round(mins / step)) * step)


def estimate(directions, ingredient_count, title=""):
    """A :class:`Timing` for a method and its number of ingredient lines,
    or None when there is no method to read. A time in the ``title``
    ("10-Minute Mug Cake") is the author's own claim, so it caps the total."""
    steps = [step for step in str(directions or "").splitlines() if step.strip()]
    if not steps:
        return None
    worked = waited = 0.0
    untimed = labour = 0
    for step in steps:
        timed = False
        for clause in CLAUSE.split(step):
            if NOT_TIME.search(clause):
                continue
            waiting = bool(WAITING.search(clause))
            found = 0.0
            for match in DURATION.finditer(clause):
                if not INTERVAL.search(clause[: match.start()]):
                    found += _minutes(match)
            if OVERNIGHT.search(clause) and not found:
                found = OVERNIGHT_MINS
            if not found or found > LONGEST_MINS:
                continue
            timed = True
            if waiting:
                waited += found
            else:
                worked += found
        if not timed:
            untimed += 1
        if LABOUR.search(step):
            labour += LABOUR_MINS
    hands_on = SETUP_MINS + PER_INGREDIENT_MINS * ingredient_count
    hands_on += PER_UNTIMED_STEP_MINS * untimed + labour
    total = _round(hands_on + worked + waited)
    claimed = _title_mins(title)
    if claimed and claimed < total and not waited:
        total = max(5, _round(claimed))
    wait = _round(waited) if waited >= 15 else 0
    return Timing(total_mins=total, wait_mins=min(wait, total))
