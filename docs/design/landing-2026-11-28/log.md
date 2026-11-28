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

## Open issues

- No version is at Site of the Day yet; the critic's path: commit to Larder,
  sticky right page, a digit-rolling counter, cleaned recipe titles.
- Recipe titles and missing-ingredient names come straight from the data
  ("Lavacake", "brown-sugar-style erythritol/stevia blend").
- Shared footer wordmark crops awkwardly in the Fraunces and Bricolage
  versions; "Find recipes" and "Browse ingredients" look alike (PantryForm).
- Heat's 01/02/03 band is generic; a worked example would be stronger.
- Shelf on desktop: match cards start below the fold.
