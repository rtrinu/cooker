# Porting the landing page into the app

The homepage (`frontend/src/pages/HomePage.tsx`) is this design, running on the app's API.

- `frontend/src/landing/engine.js` is generated from `site/app.js` + `site/wall.js` by `make_engine.py`: the script becomes `mountLanding(root, api)`, scoped to one root element, with every listener, observer, timer and frame stopped on unmount. Ranking calls the app's finder endpoint; recipe cards and steps come from the recipe endpoints (`frontend/src/landing/data.ts`).
- `frontend/src/landing/landing.css` is generated from `site/app.css` by `scope-css.cjs`: every rule is scoped to `.landing`; `:root`, `html` and `body` become the landing root.
- `frontend/src/landing/markup.html` is the page body, with links into the app's routes.

Regenerate after changing the design sources:

    uv run --no-project python docs/design/landing-2026-11-30/port/make_engine.py docs/design/landing-2026-11-30/site frontend/src/landing/engine.js
    (cd frontend && POSTCSS=$PWD/node_modules/postcss node ../docs/design/landing-2026-11-30/port/scope-css.cjs ../docs/design/landing-2026-11-30/site/app.css src/landing/landing.css)

Differences from the standalone page: ranking is the app's finder (it matches more loosely than the page's own port, so more recipes make the rail), and nutrition is whatever the API has measured; a recipe without figures says "not measured" rather than showing a number.

## Product pass (December 2026)

- `site/minirail.js` is the "How the rail ranks" mini rail. `make_engine.py` inserts it before the boot section and starts it with `api.rankDemo` and `api.examples`. The standalone page includes it but never starts it, since it has no API.
- `frontend/src/landing/rules.ts` holds the plain rules that the engine imports:
  - `finderHref`, `ctaText`, `tieRules` and `decidingRule`;
  - `pickDemo`;
  - the example kitchen, `DEMO`.
  
  It is unit-tested in `frontend/tests/landingRules.test.ts`. If you change `DEMO`, re-check it against the finder, as the commit that introduced it did.
- `port/check-home.cjs` is the desktop browser check. Run the backend, `npm run build && npx vite preview --port 4173` in `frontend/`, then:

      node docs/design/landing-2026-11-30/port/check-home.cjs http://127.0.0.1:4173

  It exits 0 when every check passes.
