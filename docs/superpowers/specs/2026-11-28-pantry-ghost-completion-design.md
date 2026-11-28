# Pantry Ghost Completion — Design

## Intent

While typing ingredients by hand, the user wants the top suggestion shown as
faded "ghost" text in the input, and Tab to accept it. Ingredient names with a
comma ("Broccoli, raw") must only ever enter the pantry as their first part
("Broccoli"): the user does not want "raw" picked as an ingredient.

## Goals

- Pantry input (Home hero and Finder compact) shows ghost text for the term
  being typed (the text after the last comma).
- Tab accepts the ghost; so does → when the caret is at the end.
- Every way of adding an ingredient (suggestion chips, Browse ingredients,
  Tab) inserts only the part of the name before the first comma, and
  suggestions that collapse to the same name show once.

## Non-goals

- No ghost on the `/recipes` search box (it has no suggestions).
- No backend change.

## Anti-goals

- Hijacking Tab when there is nothing to accept: Tab must move focus as
  normal whenever no ghost is visible.
- Ghost text for a term the user has already moved past (stale suggestions).

## Approaches

1. **Overlay behind a transparent input (chosen).** A mirror of the typed text
   in identical font and padding, followed by the faded completion, sits under
   the input. Works with the existing controlled input and both font sizes.
2. Inline selected-text completion: conflicts with React control, poor on
   mobile keyboards, cannot show a typo fix.
3. Dropdown list: not what was asked; the chips already do this.

The user picked 1.

## Design

- `pantryName(name)` in `frontend/src/lib/pantry.ts`: text before the first
  comma, trimmed. Used by chips (display, dedup, insert), by the ingredient
  picker's display name (so its selected state still matches what was
  inserted), and by Tab.
- `ghostFor(term, names)` in `frontend/src/lib/pantry.ts`, pure, given the
  current term and the suggestion names already passed through `pantryName`
  and with chosen ones removed:
  - the first name that starts with the term (case-insensitive) and is longer
    gives a continuation: the ghost shows the rest of that name after the
    typed text;
  - otherwise, if no name contains the term (a corrected typo), the first name
    gives a replacement: the ghost shows `→ Name` after the typed text;
  - otherwise (names contain but do not start with the term, e.g. "flour" →
    "Cornflour"), no ghost.
- Accepting replaces the current term with the full name, the same way
  clicking a chip does.
- Ghost shows only when the input is focused, the suggestions belong to the
  current term (not an older deferred one), and the text does not overflow the
  input. Escape hides it until the text changes.
- The ghost layer is `aria-hidden`; the chips stay the accessible way to add a
  suggestion.

## Calls left to the builder (mine, correctable)

- Typo behaviour: show the fix as `→ Name` and let Tab swap the word (user did
  not choose; my call because typo help was the previous feature's point).
- Shift+Tab is never intercepted.
- Ghost colour: the input's text colour at reduced opacity, matching each
  input's existing placeholder styling.
- Tests: Node unit tests for `pantryName` and `ghostFor`; browser check of
  Tab, →, Escape and plain Tab on both inputs.
