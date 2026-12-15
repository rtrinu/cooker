import { useQuery } from '@tanstack/react-query'
import { getStats } from '../api/client'
import { ButtonLink } from '../components/Button'
import PageHero from '../components/PageHero'
import { usePageTitle } from '../lib/usePageTitle'

const recipeSources = [
  {
    name: 'Public Domain Recipes',
    licence: 'Unlicense',
    body: 'Modern recipes released into the public domain. No attribution is required, but the source is recorded on every recipe.',
    href: 'https://publicdomainrecipes.com',
  },
  {
    name: 'Open Recipe Archive',
    licence: 'Public domain',
    body: 'Digitised historical cookbooks. Each recipe keeps its book, author, year and a link to the original edition.',
  },
  {
    name: 'USDA Team Nutrition',
    licence: 'U.S. Government work',
    body: 'Recipes from the Recipes for Healthy Kids cards, published by the U.S. Department of Agriculture.',
  },
  {
    name: 'Kaggle 64K Dishes',
    licence: 'Unverified',
    body: 'About 25,000 modern recipes from a Kaggle dataset that is labelled CC0 but does not name the original authors. Treat its licence as unconfirmed. Its generated cuisine, diet and time tags are not used.',
    href: 'https://www.kaggle.com/datasets/wafaaelhusseini/extended-recipes-dataset-64k-dishes',
  },
]

const nutritionSources = [
  {
    name: 'USDA FoodData Central',
    licence: 'CC0 1.0',
    status: 'In use',
    body: 'Per-100g nutrition for generic ingredients. The USDA asks for attribution, so the source is stored on every nutrition record.',
  },
  {
    name: 'UK CoFID (McCance & Widdowson)',
    licence: 'Open Government Licence v3.0',
    status: 'Not in use',
    body: 'Would cover UK-specific ingredients. Any public use must credit the source and Crown copyright.',
  },
  {
    name: 'Open Food Facts',
    licence: 'ODbL 1.0',
    status: 'Not enabled',
    body: 'Branded products. Its share-alike terms are why it is deliberately kept out of the main ingredient database.',
  },
]

export default function DataPage() {
  usePageTitle('Data & licences')
  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })

  const recipeTotal = stats.data?.recipes ?? '—'
  const collectionTotal = stats.data?.collections ?? '—'

  return (
    <>
      <section>
        <div className="shell grid items-end gap-14 pb-16 pt-6 lg:grid-cols-12 lg:gap-10 md:pb-24">
          <div className="lg:col-span-6">
            <PageHero
              crumb="Data & licences"
              title="Where the food comes from."
              intro="Every recipe and every nutrition figure keeps a record of its source. This page says what Cooker uses, what it does not, and what each licence asks of us."
            />
          </div>

          <div className="lg:col-span-6 lg:pb-2">
            <div aria-hidden="true" className="rail -mx-2 sm:-mx-6" />
            <section
              aria-labelledby="docket-heading"
              className="paper clip mx-2 -mt-1 -rotate-[1.2deg] px-6 pb-8 pt-9 font-print text-[0.875rem] md:px-8"
            >
              <h2 id="docket-heading" className="h-title">
                Delivery docket
              </h2>
              <dl className="mt-4 grid grid-cols-2 border-y-2 border-dashed border-print">
                <div className="flex flex-col-reverse py-3">
                  <dt className="mt-1 text-[0.75rem] font-bold uppercase tracking-wide">
                    Recipes
                  </dt>
                  <dd className="font-serif text-[clamp(3rem,2rem+3vw,4.5rem)] font-semibold leading-none tabular-nums">
                    {recipeTotal}
                  </dd>
                </div>
                <div className="flex flex-col-reverse border-l-2 border-dashed border-print py-3 pl-5">
                  <dt className="mt-1 text-[0.75rem] font-bold uppercase tracking-wide">
                    Collections
                  </dt>
                  <dd className="font-serif text-[clamp(3rem,2rem+3vw,4.5rem)] font-semibold leading-none tabular-nums">
                    {collectionTotal}
                  </dd>
                </div>
              </dl>
              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
                <dt className="font-bold uppercase">Nutrition source</dt>
                <dd>USDA FoodData Central</dd>
              </dl>
            </section>
          </div>
        </div>
      </section>

      <section className="section border-t hairline">
        <div className="shell">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-10">
            <h2 className="h-head text-cream lg:col-span-5">Recipes.</h2>
            <p className="max-w-[46ch] text-lead text-cream lg:col-span-7">
              Most collections are public domain or Unlicense. The Kaggle
              collection is the exception: its licence is unverified, and each
              of its recipes says so. The attribution stored with each recipe
              appears under its method.
            </p>
          </div>

          <ul className="paper torn mt-12 px-6 pt-2 [--torn-pad:1rem] md:px-10">
            {recipeSources.map((source) => (
              <li
                key={source.name}
                className="grid gap-x-10 gap-y-3 border-b-2 border-dashed border-print/30 py-7 last:border-b-0 md:grid-cols-12 md:items-start"
              >
                <div className="md:col-span-5">
                  <h3 className="h-title">{source.name}</h3>
                  <span className="stamp mt-3">{source.licence}</span>
                </div>
                <div className="md:col-span-7">
                  <p className="max-w-[56ch] text-body">{source.body}</p>
                  {source.href && (
                    <a
                      href={source.href}
                      target="_blank"
                      rel="noreferrer"
                      className="print-link mt-2"
                    >
                      Visit the collection →
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section border-t hairline">
        <div className="shell">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-10">
            <h2 className="h-head text-cream lg:col-span-5">Nutrition.</h2>
            <p className="max-w-[56ch] text-body text-cream lg:col-span-7">
              Nutrition is matched to ingredients, converted to grams and
              summed. Missing values stay missing; they are never counted as
              zero. Every panel records how many ingredients converted, the
              weight those lines represent and a confidence score. Warnings
              name any ambiguous measures or failed sanity checks.
            </p>
          </div>

          <ul className="mt-12 border-y-2 border-dashed border-cream/30">
            {nutritionSources.map((source) => {
              const inUse = source.status === 'In use'
              return (
                <li
                  key={source.name}
                  className="grid gap-x-10 gap-y-3 border-b-2 border-dashed border-cream/20 py-7 last:border-b-0 md:grid-cols-12 md:items-baseline"
                >
                  <div className="md:col-span-5">
                    <h3 className="h-title text-cream">{source.name}</h3>
                    <p className="mt-1.5 font-print text-[0.8125rem] font-bold uppercase tracking-wide text-cream-soft">
                      {source.licence}
                    </p>
                  </div>
                  <p className="max-w-[52ch] text-body text-cream-soft md:col-span-5">
                    {source.body}
                  </p>
                  <p className="md:col-span-2 md:text-right">
                    <span
                      className={`stamp ${
                        inUse ? 'text-heat' : 'text-cream-soft opacity-70'
                      }`}
                    >
                      {source.status}
                    </span>
                  </p>
                </li>
              )
            })}
          </ul>

          <p className="mt-8 max-w-2xl text-small text-cream-soft">
            This page is an engineering summary, not legal advice. The full
            notes live in <code>DATA_LICENSES.md</code> beside the source code.
          </p>
        </div>
      </section>

      <section className="section relative isolate overflow-hidden border-t hairline text-center before:absolute before:inset-0 before:-z-10 before:bg-[radial-gradient(ellipse_min(620px,90vw)_300px_at_50%_55%,rgb(255_140_50/0.4),transparent_100%)]">
        <div className="shell flex flex-col items-center">
          <h2 className="h-head text-cream">No invented figures.</h2>
          <p className="mt-6 max-w-[48ch] text-lead text-cream">
            When only some ingredients can be measured, the panel is marked
            as a lower bound. When a recipe has no reliable serving count, it
            keeps that gap visible instead of guessing.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <ButtonLink to="/recipes" big>
              Browse the recipes
              <span aria-hidden="true">→</span>
            </ButtonLink>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="btn btn-quiet btn-big"
            >
              Read the API reference
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
