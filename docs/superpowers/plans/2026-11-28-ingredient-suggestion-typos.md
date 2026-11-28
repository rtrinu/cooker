# Typo-Tolerant Ingredient Suggestions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the exact ingredient-suggestion search finds nothing, correct misspelt words against the ingredient-name vocabulary and search again.

**Architecture:** A pure helper corrects typed words with `difflib.get_close_matches` against a vocabulary set. `suggest_ingredients` keeps its exact query and, only on zero results, builds the vocabulary from used ingredient names, corrects the words, and reruns the same filtering with one `icontains` per corrected word.

**Tech Stack:** Django 5 + django-ninja, Python stdlib `difflib` and `re`, Django `TestCase` with `ninja.testing.TestClient`.

**Spec:** `docs/superpowers/specs/2026-11-28-ingredient-suggestion-typos-design.md`

## Global Constraints

- No new dependencies.
- Fallback runs only when the exact search returns no suggestions; correct spellings return exactly what they return today.
- Correct only words of 4+ letters not in the vocabulary, via `difflib.get_close_matches(word, vocab, n=1, cutoff=0.8)`.
- Vocabulary: distinct lowercase alphabetic words (3+ letters) across names of ingredients some recipe uses; built per fallback call, no cache.
- If no word changed, return `[]`.
- Response shape unchanged; no frontend change.

## Review Focus

- A miss whose words are all already in the vocabulary (e.g. "flour sugar" with no single name containing both): no correction happens and the result must be `[]`, not a re-run of the same query. Pinned by `test_suggestions_return_nothing_when_no_word_changes`.
- Short typos ("egg" → "eg", "oyl"): under 4 letters stay as typed and give no suggestions. Pinned by `test_suggestions_do_not_correct_short_words`.
- Mixed input where one word is right and one is misspelt ("flour suger"): the correct word is kept, the misspelt one corrected, names must contain both. Pinned by `test_suggestions_correct_only_the_misspelt_word`.
- Upper case and extra spaces in the typo ("  BROCOLI "): matched case-insensitively. Pinned by `test_suggestions_correct_a_misspelt_word` using mixed case.
- Unused ingredients never appear through the fallback either. Pinned by `test_suggestions_correct_a_misspelt_word` creating an unused near-match.

---

## File Structure

- Modify `backend/recipes/routers/ingredients.py` — add `correct_words` and `used_vocabulary`, refactor the existing ordering + compound filter into `_suggestion_rows(queryset, limit)` so the exact and corrected queries share it.
- Modify `backend/recipes/tests_api.py` — new tests in `ApiTests`.

---

### Task 1: Typo fallback for `/ingredients/suggestions`

**Files:**
- Modify: `backend/recipes/routers/ingredients.py:33-60`
- Test: `backend/recipes/tests_api.py` (class `ApiTests`, after `test_ingredient_suggestions_only_include_used_ingredients`)

**Interfaces:**
- Produces (module-level in `routers/ingredients.py`):
  - `correct_words(text: str, vocabulary: set[str]) -> list[str] | None` — lowercase words of `text` (`re.findall(r"[a-z]+", text.casefold())`), each 4+ letter word not in `vocabulary` replaced by its closest match (cutoff 0.8) when one exists; returns `None` if nothing changed.
  - `used_vocabulary() -> set[str]` — words (3+ letters, same regex) from names of ingredients with `recipeingredient__isnull=False`.
  - `_suggestion_rows(ingredients: QuerySet, limit: int) -> list[Ingredient]` — the existing `Length` ordering, `[: limit * 4]` slice, compound-marker filter and `[:limit]`.

- [ ] **Step 1: Write the failing tests** in `ApiTests`. Fixture names are `Flour` and `Sugar` (both used); add a used `Broccoli, raw` per test via a `RecipeIngredient` on `self.recipe` (`position=3`) where needed. Helper inside the class:

  ```python
  def _suggest(self, q):
      response = self.client.get("/ingredients/suggestions", query_params={"q": q})
      self.assertEqual(response.status_code, 200)
      return [item["name"] for item in response.json()]

  def _use(self, name):
      ingredient = Ingredient.objects.create(name=name, category="vegetables")
      RecipeIngredient.objects.create(
          recipe=self.recipe, ingredient=ingredient, quantity_text="1 cup", position=3
      )
      return ingredient
  ```

  Tests:
  - `test_suggestions_correct_a_misspelt_word`: `_use("Broccoli, raw")`; `Ingredient.objects.create(name="Broccolini", category="vegetables")` (unused); `assertEqual(self._suggest("  BROCOLI "), ["Broccoli, raw"])`.
  - `test_suggestions_keep_exact_matches_unchanged`: `assertEqual(self._suggest("flour"), ["Flour"])` and `assertEqual(self._suggest("flo"), ["Flour"])`.
  - `test_suggestions_correct_only_the_misspelt_word`: `_use("Flour, sugar blend")`; `assertEqual(self._suggest("flour suger"), ["Flour, sugar blend"])`.
  - `test_suggestions_return_nothing_for_nonsense`: `assertEqual(self._suggest("qwerty"), [])`.
  - `test_suggestions_do_not_correct_short_words`: `assertEqual(self._suggest("flr"), [])`.
  - `test_suggestions_return_nothing_when_no_word_changes`: `assertEqual(self._suggest("sugar flour"), [])` (both words known, no name holds "sugar flour").

- [ ] **Step 2: Run to verify they fail**

  Run: `cd /home/rohan/code/cooker && uv run --no-sync python backend/manage.py test recipes.tests_api --verbosity 1`
  Expected: FAIL — `test_suggestions_correct_a_misspelt_word` and `test_suggestions_correct_only_the_misspelt_word` get `[]`; the other four new tests already pass (they pin today's behaviour).

- [ ] **Step 3: Implement** `correct_words`, `used_vocabulary`, `_suggestion_rows` and the fallback in `suggest_ingredients`: run `_suggestion_rows` on the exact query; if empty, `words = correct_words(text, used_vocabulary())`; if `words` is `None` return `[]`; else filter used ingredients with one `name__icontains` per word and return `_suggestion_rows(...)`. Keep the existing docstring and the compound-line comment; add a one-line comment on why the fallback only runs on a miss.

- [ ] **Step 4: Run the tests**

  Run: `cd /home/rohan/code/cooker && uv run --no-sync python backend/manage.py test recipes --verbosity 1`
  Expected: OK (all suites, including the 6 new tests).

- [ ] **Step 5: Spot-check on real data**

  Run: `cd /home/rohan/code/cooker/backend && ../.venv/bin/python manage.py shell -c "from recipes.routers.ingredients import correct_words, used_vocabulary; v = used_vocabulary(); print([correct_words(t, v) for t in ['brocoli', 'chiken', 'garlik', 'buter', 'qwerty', 'egg']])"`
  Expected: `[['broccoli'], ['chicken'], ['garlic'], ['butter'], None, None]`.

- [ ] **Step 6: Commit**

  ```bash
  git add backend/recipes/routers/ingredients.py backend/recipes/tests_api.py
  git commit -m "feat(ingredients): suggest close matches for misspelt words"
  ```
