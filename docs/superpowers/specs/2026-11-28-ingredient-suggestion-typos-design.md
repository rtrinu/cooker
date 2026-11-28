# Ingredient Suggestions Tolerate Typos — Design

## Intent

When a user types ingredients by hand, a misspelt word ("brocoli", "tomatoe",
"cinamon") currently empties the "Add an ingredient" suggestion chips, because
`/api/ingredients/suggestions` only matches names that contain the exact text.
The user wants suggestions while typing to fall back to similar matches, so a
typo still offers the right ingredient to click.

## Goals

- A misspelt word in the pantry input still produces suggestions for the
  ingredient the user most likely meant.
- Correct spellings behave exactly as today (same results, same order).

## Non-goals

- The finder search itself does not autocorrect; an unmatched term still shows
  in "No recipe uses: …".
- The user's typed text is never rewritten; they pick a suggestion chip as now.
- No "Did you mean" label or new UI; the existing chip row shows the matches.

## Anti-goals

- Wildly unrelated suggestions for short or nonsense input. A miss stays empty
  rather than guessing badly.

## Approaches

1. **Backend fallback with stdlib `difflib` (chosen).** Exact search first;
   only when it returns nothing, correct each typed word against the
   vocabulary of words in used ingredient names, then search with the
   corrected words. No new dependency, one owner for the logic, fast enough
   for ~1,700 names.
2. Backend with `rapidfuzz`: better scoring for transpositions and faster, but
   a new dependency for a list small enough not to need it.
3. In the browser: ship all ~1,700 names (~60 KB) and match client-side. No
   round trip, but splits matching logic from the backend and costs every
   visitor the download.

The user picked the recommendation (1).

## Design

- `suggest_ingredients` in `backend/recipes/routers/ingredients.py` keeps its
  current exact `name__icontains` query, ordering and compound-line filter.
- If that yields no suggestions, it tries a corrected query:
  - Split the typed text into lowercase words.
  - Each word of 4+ letters that is not in the vocabulary is replaced by its
    closest vocabulary word via `difflib.get_close_matches(word, vocab, n=1,
    cutoff=0.8)`. Words under 4 letters, and words with no close match, are
    kept as typed.
  - If no word changed, return `[]`.
  - Otherwise return used ingredients whose name contains every corrected word
    (one `icontains` filter per word), with the same ordering, compound-line
    filter and `limit`.
- Vocabulary: the distinct lowercase alphabetic words (3+ letters) across names
  of ingredients some recipe uses, built once per process and cached.
- Response shape is unchanged, so the frontend needs no change.

## Calls left to the builder (mine, correctable)

- Fallback triggers only on zero exact results, not "few" — keeps correct
  spellings untouched.
- Cutoff 0.8 and 4-letter minimum: tuned so "brocoli" → "broccoli" and
  "tomatoe" → "tomato" work while short words do not drift. Adjust if tests
  show misses.
- The vocabulary cache lives for the server process; after importing new
  recipes, restart the server to pick up new words.
- Tests go in `backend/recipes/tests_api.py`: typo returns the right
  ingredient, correct spelling unchanged, nonsense input returns `[]`, short
  typo is not corrected.
