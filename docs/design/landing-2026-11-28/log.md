# Landing page redesign — design log

## Brief

Redesign `/` as several versions, each held to an Awwwards Site of the Day
bar, switchable through a tweak panel. At least one version keeps the
original palette. Medium effort: one critique round.

## Versions

| Version | Palette | Type | Signature moment |
|---|---|---|---|
| Heat | orange `#ff7a1f`, ink `#050f16` (original) | Anton caps | Giant live recipe count that lands (squash and settle) whenever the pantry changes; top matches with coverage bars |
| Larder | paper `#efe6d4`, bottle green `#173a28`, tomato `#c8402a` | Fraunces (soft, wonky italic) | Cookbook spread; ticking a staple draws a pencil tick; index entries with dotted leaders and "Still need …" |
| Shelf | aubergine `#150f1b`, saffron `#f4b53f`, cream | Bricolage Grotesque | Staple tiles that light up with a glow; coverage rings on match cards |

## System

Each version is the project's own token set (`--color-heat`, `--color-ink`,
`--color-field`, `--color-muted-field`, `--font-display`) re-valued on
`html[data-home]`, so shared components (PantryForm, buttons, header,
footer) follow without forks. One new token, `--color-accent`, carries
Larder's red pencil.

## Motion (Disney principles)

- Count landing: squash and stretch + slow in/out (`home-land`).
- Tile and staple press: anticipation dip, overshoot, settle (`home-press`).
- Pencil tick: straight-ahead action, drawn start to end (`home-draw`).
- Match lists: staging and overlapping action via a 70 ms stagger (`home-rise`).
- Count tween: slow-out quartic over 700 ms (`useCountUp`).
All scale with the tweak panel's motion setting and stop under reduced motion.

## Assets

No image-generation keys in the project or environment (fal, OpenAI, Gemini,
Replicate …). Imagery is typographic and code-drawn (SVG tick, rings, grain).

## Content

- Staples: 18 everyday ingredients, each checked to return finder matches.
- Live list ranks by `mode: 'most'` (recipes using more of the pantry first).
- Missing items shown as pantry names ("Sugars", not "Sugars, granulated").

## Critique rounds

### Round 1 (fresh critic, harsh, Awwwards criteria)

| Version | Design | Usability | Creativity | Content | Overall |
|---|---|---|---|---|---|
| Heat | 6.5 | 5.5 | 6 | 6 | 6.05 |
| Larder | 7.5 | 6 | 7 | 6.5 | 6.85 |
| Shelf | 6.5 | 7 | 6 | 5.5 | 6.45 |

Site of the Day needs about 9. Fixed, biggest first:
- Phones: live count and closest recipe pinned in a top bar (`LiveBar`).
- Ingredients shown three times: landing hides the chip row (`showChosen`).
- Every match tied at "3 of 4": client re-ranks a wider page by least to buy.
- Heat: poster type now resizes to fit the pantry (`.heat-fit`), so the
  placeholder and typed list never clip; count label at lead size; five
  matches fill the panel.
- Larder: "You can make" became "Within reach" (honest); dotted leader sits
  on the title's last line; "still need …" in italic tomato, lowercase
  pantry names; tighter checklist.
- Shelf: count at poster size on the headline baseline; shorter tiles in two
  rows; tamer glow; cards say what to buy and put "3/4" inside the ring.
- Manifesto aligned to the grid and broken into three lines.
- Dead ticker (junk ingredient names) and its CSS removed.

### Owner's changes (after round 1)

Find recipes and Browse ingredients removed from the landing (Enter
searches); recipe matches as pills that open into bouncing ingredient
chips; image placeholders above the three features; slower checkbox press
and tick; no green grounds in Larder (input, footer, phone bar on paper);
counter rolls with rotation and blur.

### Round 2 (Larder only): 6.65

Design 7.5, Usability 5.5, Creativity 7, Content 6. Broken: the count dove
to 0 while each query loaded. Fixed:
- Count holds the last real value while loading and fades to 55%; debounce
  150 ms.
- Counter rebuilt as drums: one 0–9 strip per digit sliding to its figure,
  right-most first (60 ms stagger), tilting back 28° and blurring only while
  it turns (WAAPI), no intermediate totals.
- Ranking closest first (least to buy, then coverage); pills say "N to
  buy"; label "Use what you have" instead of "Within reach".
- Bracketed notes stripped from names; chips clamp at 22ch with a title.
- Chips in Fraunces with drawn ticks (have) and a dashed "+" (need); open
  pill gets a pencil ring that draws around it.
- Input in italic Fraunces at title size on a ruled line, tomato caret;
  hint as a tracked caption; nav in the book's italic.
- Phones: nine staples then "More staples"; the bar appears only once the
  header scrolls away, with a rolling count and a two-line title.
- Below the fold stays on paper with a spine rule; notes staggered (middle
  lower) with 4:5 / 1:1 / 4:5 image frames; footer wordmark uncropped.
- Right page sticky on desktop; count sized clamp(6.5rem, 14vw, 13.5rem).

## Open issues

- No version is at Site of the Day yet; the critic's path: commit to Larder,
  sticky right page, a digit-rolling counter, cleaned recipe titles.
- Recipe titles and missing-ingredient names come straight from the data
  ("Lavacake", "brown-sugar-style erythritol/stevia blend").
- Shared footer wordmark crops awkwardly in the Fraunces and Bricolage
  versions; "Find recipes" and "Browse ingredients" look alike (PantryForm).
- Heat's 01/02/03 band is generic; a worked example would be stronger.
- Shelf on desktop: match cards start below the fold.

## Round 3: Larder only, nine iterations and a tweak system (2026-11-29)

Brief from the owner: stick with Larder, make nine iterations of it, each
aiming at Site of the Day, and a tweak UI to switch between them and adjust
the page. Larder is now the default version; Heat and Shelf stay reachable
from the panel.

### The nine

Each takes a different cookbook object as its picture of "what's in the
cupboard → what it cooks". All share the system (paper, bottle green,
tomato pencil, Fraunces, drawn ticks, the drum counter, the lower notes).

1. Spread: two facing pages (the round 2 layout).
2. Index: back-of-book index, letter heads, dotted leaders.
3. Recipe box: you write on a ruled index card; the closest recipes are the
   cards behind it.
4. Contents: contents page; matches are chapters, the count is the edition.
5. Stock book: ruled ledger, tabular figures, double-ruled foot.
6. Margins: one column of prose with tappable staples; count circled in the
   margin, matches as footnotes.
7. Shelf: jar labels on shelf boards; a tick stamps the label; the count
   hangs on a tag.
8. Almanac: broadsheet front page dated today; the count is the headline.
9. Pocket: narrow pocket book with the count as a drop cap, results on the
   facing page.

### Tweak system

All state is in the URL (`?it=…&paper=…`), so a setup is a link. Panel
(dev, or `?tweaks`): iteration picker (3×3, `[` `]` to step, `.` folds),
paper, ink, pencil, Fraunces weight and softness, type scale, density
(spacing × 0.8/1/1.3), pencil mark (tick, ring, strike), motion, grain,
guides (8px baseline + 12 columns), reset, copy link. Tokens are set on
`<html>` (`--color-*`, `--larder-wght`, `--larder-soft`, `--density`), so
the shared header and footer follow. The pantry lives above the iterations,
so ticks survive switching.

Code: `frontend/src/pages/home/larder/` (`options.ts`, `hooks.ts`,
`parts.tsx`, `iterations/*.tsx`).

### Critique round 3 (fresh critic, before fixes)

Almanac 6.80 · Margins 6.40 · Contents 6.25 · Ledger 6.20 · Box 6.05 ·
Spread 5.90 · Index 5.75 · Pocket 5.70 · Shelf 5.65. None at SOTD.

Fixed after the round:
- Drum counter clipped the right of Fraunces' 0: drums now clip only top
  and bottom (`clip-path`), so figures may overhang their advance width.
- Pantry input cut text mid-letter: it fades out before the clear button,
  the ruled line kept solid.
- Copy claimed "you can make" while listing things to buy: now "use what
  you have"; Stock book's foot reads "Closest 6 of 24" instead of a total
  that wasn't a sum.
- "Nothing here uses Butter." → serif italic, lowercase, "No recipe in the
  book uses butter yet."
- Match titles wrap instead of truncating, leaders and "to buy" sit on the
  last line (`align-items: last baseline`).
- Inline ticks land after the punctuation; inline staples are a real mode
  (`inline`), not conflicting utility classes.
- Index: stray "R" and the doubled label removed; entries in 2–3 columns.
- Margins: count above the prose on phones, ring wider and closed,
  footnote figures on the cap line.
- Shelf: results and tag moved beside the shelves (above the fold).
- Pocket: results on a facing page on desktop.
- Almanac: masthead about a third shorter, wider lead column, date kept on
  phones, headline measure widened.
- Recipe box on phones: narrower card margin, hint on one ruled line.
- Pills could push the page wider on phones (Spread): fixed.
- Tweak panel portalled to `<body>`; guides and grain no longer cover it.

Verified: all nine at 360/390/768/1024/1280/1440/1920 with no horizontal
overflow and no console errors or warnings; tick draw, pill stagger and drum
roll read frame by frame at 10× slow motion; typecheck, lint and tests
clean. Not re-scored after the fixes.

### Open issues

- No iteration is at SOTD yet. Strongest: Almanac, then Margins.
- Signature motion per object is still missing (card slides forward,
  label stamps across the label, headline resets like type). The tick is
  small at 16px.
- Spread's right page needs book structure; the pills read as app UI.
- Recipe box: the cards behind should be the top three, fanned and
  clickable; desktop lower left is empty.
- Shelf: labels are pills with a double rule; draw real labels.
- Almanac: two nameplates (site "Cooker" and "The Larder"); critic saw a
  small scroll jump on tick, not reproduced yet.
- Index and Stock book put 18 staples before the results on phones (the
  LiveBar carries the count once the header scrolls away).
- Pocket's drop cap isn't fitted to exactly three lines.
- Image slots still empty: no image-model key in this environment.
- Shared footer: "Open the finder" button off-style; footer column
  alignment.

## Round 4 (2026-11-29): a physical object per iteration

Shared: the three image slots became pencil sketches (torn list and
pencil, open book with ribbon, pot with steam) that draw stroke by stroke
when first seen; ticks larger; the footer took the book's voice (italic
serif link, colophon columns aligned left). Box fans the top three matches
as clickable cards rising from behind the front card (follow-through);
Shelf stands staples in jars and stamps "In" (anticipation, squash, settle;
the jar knocks down as secondary action); Stock book redraws its double
rule per total and rules empty rows; Almanac became its own nameplate
("Cooker", the site wordmark steps aside); Spread got folios and a gutter.

Critique round 4: Box 7.15 · Margins 7.05 · Ledger 6.95 · Almanac 6.75 ·
Index 6.65 · Contents 6.60 · Spread 6.40 · Shelf 6.30 · Pocket 6.15.

## Round 5: honest counts and real objects

Index leaders end in live per-staple recipe counts (one cached finder
query per staple). Contents sets "to buy" as page numbers. Stock book
splits stock in two columns. Shelf jars vary height, lid and shoulder.
Pocket became an open book with page edges and a gutter. Captions say
"use something you have" (what the count counts). Sketch strokes hidden
until drawn (round caps left dots); counter padded so a right-aligned
figure meets the grid edge; note titles share a baseline (middle note
offset 25% of its column); phone bar cleans names and uses the serif.

Critique round 5: Almanac 7.70 · Contents 7.50 · Box 7.40 · Index 7.30 ·
Margins 7.15 · Ledger 7.00 · Pocket 7.00 · Spread 6.80 · Shelf 6.55.

## Round 6: empty states, honesty, folds

Empty results show a dimmed, labelled example (onion, garlic, tomato).
Almanac: "start in your cupboard", a deck with how far the closest recipe
is, and a most-used-staple story when empty. Phones fold staples after
nine; Stock book keeps two columns. Sketches keep a faint underdrawing.
"To buy", footer links and the phone bar in Fraunces. Inline ticks over
their word. Shelf jars hold tinted contents. Pocket fits the viewport and
is a page on phones.

Critique round 6: Almanac 7.63 · Ledger 7.45 · Index 7.31 · Contents 7.28 ·
Margins 7.24 · Spread 6.97 · Pocket 6.87 · Box 6.73 · Shelf 6.63.

Scores have plateaued (round 5: 6.55–7.70; round 6: 6.63–7.63). Different
fresh critics move a version by ±0.7, so a single round's ranking is noisy;
the stable signal is Almanac and Stock book at Honorable Mention level and
none at SOTD.

### What stands between the best and 8.5+ (round 6 critic)

- The count drops on the first tick (all 30 → the ones that use something):
  lead with how close the nearest recipe is instead.
- The page jumps when a staple is ticked; the phone bar should appear only
  once the hero count leaves the screen.
- The typed list fades out instead of wrapping; zero-match staples should
  be dimmed up front; the example label should read as a sentence.
- Fold discipline at 1440 (index, contents, almanac, ledger).
- Almanac needs live typography (deck rewriting as you tick, columns
  re-setting), a first screen holding masthead, headline, cupboard and lead
  story, and one memorable moment.
- Everything below the hero (three sketches, manifesto, footer) is not yet
  as ambitious as the heroes. The cropped footer wordmark reads as dated.
- Per version: Margins' ticks mis-anchor on wrapped words; Shelf's jars
  still read as cards and the stamp covers labels; Box's back cards clip;
  Pocket's right page wraps titles in a narrow column.
