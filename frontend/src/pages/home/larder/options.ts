// Everything the tweak panel can change about the Larder theme. Each option
// is a named value so a setup reads well in a URL (?it=index&paper=oat).

export type Option = { id: string; label: string; value: string }

export const ITERATIONS = [
  {
    id: 'spread',
    label: 'Spread',
    note: 'Two facing pages: the cupboard, then what it cooks.',
  },
  {
    id: 'index',
    label: 'Index',
    note: 'The back of the book. Letters, leaders, page numbers.',
  },
  {
    id: 'box',
    label: 'Recipe box',
    note: 'Write on the card. The matches are the cards behind it.',
  },
  {
    id: 'contents',
    label: 'Contents',
    note: 'A contents page. Every match is a chapter.',
  },
  {
    id: 'ledger',
    label: 'Stock book',
    note: 'A ruled ledger. The count is the total, double ruled.',
  },
  {
    id: 'margins',
    label: 'Margins',
    note: 'One column of prose, the count circled in the margin.',
  },
  {
    id: 'shelf',
    label: 'Shelf',
    note: 'Jar labels on shelf lines. A tick stamps the label.',
  },
  {
    id: 'almanac',
    label: 'Almanac',
    note: 'A front page, dated today. The count is the headline.',
  },
  {
    id: 'pocket',
    label: 'Pocket',
    note: 'A narrow pocket book. The count is the drop cap.',
  },
] as const

export type IterationId = (typeof ITERATIONS)[number]['id']

// Paper sets the ground (--color-heat) and the raised surface (--color-field).
export const PAPERS: (Option & { field: string })[] = [
  { id: 'cream', label: 'Cream', value: '#efe6d4', field: '#f8f1e3' },
  { id: 'bone', label: 'Bone', value: '#f3efe6', field: '#fbf9f4' },
  { id: 'oat', label: 'Oat', value: '#e4d8bf', field: '#efe6d2' },
  { id: 'butter', label: 'Butter', value: '#f2e3b8', field: '#f8eed0' },
]

export const INKS: Option[] = [
  { id: 'bottle', label: 'Bottle green', value: '#173a28' },
  { id: 'gall', label: 'Iron gall', value: '#26211c' },
  { id: 'navy', label: 'Navy', value: '#1b2a42' },
  { id: 'sepia', label: 'Sepia', value: '#4a2e1d' },
]

export const ACCENTS: Option[] = [
  { id: 'tomato', label: 'Tomato', value: '#c8402a' },
  { id: 'mustard', label: 'Mustard', value: '#a8760f' },
  { id: 'beet', label: 'Beet', value: '#8a2b52' },
  { id: 'sage', label: 'Sage', value: '#4f7a4a' },
]

export const DENSITIES: Option[] = [
  { id: 'tight', label: 'Tight', value: '0.8' },
  { id: 'book', label: 'Book', value: '1' },
  { id: 'airy', label: 'Airy', value: '1.3' },
]

export const MARKS = ['tick', 'ring', 'strike'] as const
export type MarkStyle = (typeof MARKS)[number]

export type LarderTweaks = {
  iteration: (typeof ITERATIONS)[number]
  paper: (typeof PAPERS)[number]
  ink: Option
  accent: Option
  weight: number
  soft: number
  density: Option
  mark: MarkStyle
  guides: boolean
}

function pick<T extends { id: string }>(list: readonly T[], id: string | null) {
  return list.find((item) => item.id === id) ?? list[0]
}

function within(
  raw: string | null,
  min: number,
  max: number,
  fallback: number,
) {
  const value = Number(raw)
  return raw !== null && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fallback
}

export function readLarder(params: URLSearchParams): LarderTweaks {
  const mark = params.get('mark') as MarkStyle
  return {
    iteration: pick(ITERATIONS, params.get('it')),
    paper: pick(PAPERS, params.get('paper')),
    ink: pick(INKS, params.get('ink')),
    accent: pick(ACCENTS, params.get('accent')),
    weight: within(params.get('wght'), 300, 620, 380),
    soft: within(params.get('soft'), 0, 100, 60),
    density: pick(DENSITIES, params.get('density')),
    mark: MARKS.includes(mark) ? mark : 'tick',
    guides: params.has('guides'),
  }
}

// The tokens a Larder setup puts on <html>.
export function larderTokens(larder: LarderTweaks): Record<string, string> {
  return {
    '--color-heat': larder.paper.value,
    '--color-field': larder.paper.field,
    '--color-ink': larder.ink.value,
    '--larder-ink': larder.ink.value,
    '--larder-paper': larder.paper.value,
    '--color-accent': larder.accent.value,
    '--larder-wght': String(larder.weight),
    '--larder-soft': String(larder.soft),
    '--density': larder.density.value,
  }
}

export const LARDER_PARAMS = [
  'it',
  'paper',
  'ink',
  'accent',
  'wght',
  'soft',
  'density',
  'mark',
  'guides',
]
