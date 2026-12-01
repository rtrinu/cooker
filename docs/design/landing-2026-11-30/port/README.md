# Porting the landing page into the app

The homepage (`frontend/src/pages/HomePage.tsx`) is this design, running on the app's API.

- `frontend/src/landing/engine.js` is generated from `site/app.js` + `site/wall.js` by `make_engine.py`: the script becomes `mountLanding(root, api)`, scoped to one root element, with every listener, observer, timer and frame stopped on unmount. Ranking calls the app's finder endpoint; recipe cards and steps come from the recipe endpoints (`frontend/src/landing/data.ts`).
- `frontend/src/landing/landing.css` is generated from `site/app.css` by `scope-css.cjs`: every rule is scoped to `.landing`; `:root`, `html` and `body` become the landing root.
- `frontend/src/landing/markup.html` is the page body, with links into the app's routes.

Regenerate after changing the design sources:

    uv run --no-project python docs/design/landing-2026-11-30/port/make_engine.py docs/design/landing-2026-11-30/site frontend/src/landing/engine.js
    (cd frontend && POSTCSS=$PWD/node_modules/postcss node ../docs/design/landing-2026-11-30/port/scope-css.cjs ../docs/design/landing-2026-11-30/site/app.css src/landing/landing.css)

Differences from the standalone page: ranking is the app's finder (it matches more loosely than the page's own port, so more recipes make the rail), and nutrition is whatever the API has measured; a recipe without figures says "not measured" rather than showing a number.
