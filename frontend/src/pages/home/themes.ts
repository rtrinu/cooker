import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/fraunces'

export type VersionId = 'heat' | 'larder' | 'shelf'

export type Accent = {
  id: string
  label: string
  // CSS custom properties set on <html> while the landing page shows.
  tokens: Record<string, string>
}

export type Version = {
  id: VersionId
  label: string
  note: string
  accents: Accent[]
}

// Base palettes and type live in index.css under html[data-home="…"]; an
// accent only overrides a token or two on top.
export const VERSIONS: Version[] = [
  {
    id: 'heat',
    label: 'Heat',
    note: 'The original orange and ink. A poster that counts as you type.',
    accents: [
      { id: 'orange', label: 'Orange', tokens: { '--color-heat': '#ff7a1f' } },
      { id: 'chili', label: 'Chili', tokens: { '--color-heat': '#ff5b2e' } },
      { id: 'yolk', label: 'Yolk', tokens: { '--color-heat': '#ffa424' } },
    ],
  },
  {
    id: 'larder',
    label: 'Larder',
    note: 'A cookbook spread. Paper, bottle green and a red pencil.',
    accents: [
      {
        id: 'tomato',
        label: 'Tomato',
        tokens: { '--color-accent': '#c8402a' },
      },
      {
        id: 'mustard',
        label: 'Mustard',
        tokens: { '--color-accent': '#b9841a' },
      },
      { id: 'beet', label: 'Beet', tokens: { '--color-accent': '#8a2b52' } },
    ],
  },
  {
    id: 'shelf',
    label: 'Shelf',
    note: 'A dark pantry. Light up what you have.',
    accents: [
      {
        id: 'saffron',
        label: 'Saffron',
        tokens: { '--color-heat': '#f4b53f' },
      },
      { id: 'mint', label: 'Mint', tokens: { '--color-heat': '#7fd8b2' } },
      { id: 'coral', label: 'Coral', tokens: { '--color-heat': '#ff806e' } },
    ],
  },
]

export function findVersion(id: string | null) {
  return (
    VERSIONS.find((version) => version.id === id) ??
    VERSIONS.find((version) => version.id === 'larder')!
  )
}
