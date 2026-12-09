"""Amounts the owner entered for recipe lines whose source gives none.

Some source recipes list an ingredient with no amount ("Rice", "Puff
pastry"). The owner fills these in on the amounts page; the answers are kept
in ``data/entered_amounts.json`` so a re-import does not lose them. Each entry
names the recipe slug, the line's ingredient text and the quantity, for
example ``{"recipe": "pdr-arroz-chaufa", "line": "Rice", "quantity": "2
cups"}``. "0 g" records a line that is not eaten (a soup stone).

An entry only fills a line that still has no amount: an amount from the
source always wins.
"""

import json
from pathlib import Path

from .models import RecipeIngredient

ENTERED_AMOUNTS = Path(__file__).resolve().parent / "data" / "entered_amounts.json"


def apply_entered_amounts(path=None):
    """Fill empty quantities from the entered-amounts file.

    Returns ``(applied, warnings)``: how many lines were filled, and one
    message per entry whose recipe line no longer exists.
    """
    path = Path(path or ENTERED_AMOUNTS)
    if not path.exists():
        return 0, []
    applied = 0
    warnings = []
    for entry in json.loads(path.read_text(encoding="utf8")):
        lines = RecipeIngredient.objects.filter(
            recipe__slug=entry["recipe"], raw_text=entry["line"]
        )
        if not lines.exists():
            warnings.append(f"{entry['recipe']}: no line {entry['line']!r}")
            continue
        applied += lines.filter(quantity_text="").update(
            quantity_text=str(entry["quantity"])[:50]
        )
    return applied, warnings
