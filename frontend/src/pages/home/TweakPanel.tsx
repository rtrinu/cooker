import { useEffect, useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  ACCENTS,
  DENSITIES,
  INKS,
  ITERATIONS,
  MARKS,
  PAPERS,
  type Option,
} from './larder/options'
import { VERSIONS } from './themes'
import type { Motion, Tweaks } from './useTweaks'

const MOTIONS: Motion[] = ['off', 'calm', 'lively']

// Tooling chrome, not part of any design: fixed neutral colours so it reads
// the same over every version and paper.
const chip =
  'min-h-9 flex-1 rounded-md px-2 text-[13px] font-medium transition-colors aria-pressed:bg-white aria-pressed:text-neutral-950 hover:bg-white/15'

const heading = 'mb-1.5 text-[11px] uppercase tracking-[0.08em] text-white/50'

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  name = (option: T) => option,
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  name?: (option: T) => string
}) {
  return (
    <div role="group" aria-label={label}>
      <p className={heading}>{label}</p>
      <div className="flex gap-1 rounded-lg bg-white/10 p-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`${chip} capitalize`}
          >
            {name(option)}
          </button>
        ))}
      </div>
    </div>
  )
}

function Swatches({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Option[]
  value: Option
  onChange: (id: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className={heading}>
        {label} ·{' '}
        <span className="text-white/80 normal-case">{value.label}</span>
      </p>
      <div className="flex gap-2">
        {options.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={item.id === value.id}
            aria-label={item.label}
            title={item.label}
            onClick={() => onChange(item.id)}
            style={{ backgroundColor: item.value }}
            className="size-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-neutral-950 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)] transition-shadow aria-checked:ring-white"
          />
        ))}
      </div>
    </div>
  )
}

function Slider({
  label,
  value,
  shown,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  value: number
  shown: string
  min: number
  max: number
  step: number
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={`${heading} flex justify-between`}>
        {label} <span className="tabular-nums normal-case">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full accent-white"
      />
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-white/10 pt-4">
      <p className="text-[12px] font-semibold text-white/85">{title}</p>
      {children}
    </section>
  )
}

function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  )
}

export default function TweakPanel({
  tweaks,
  set,
  resetLarder,
}: {
  tweaks: Tweaks
  set: (key: string, value: string | null) => void
  resetLarder: () => void
}) {
  const [open, setOpen] = useState(true)
  const [copied, setCopied] = useState(false)
  const panelId = useId()
  const { version, accent, scale, motion, grain, larder } = tweaks
  const isLarder = version.id === 'larder'
  const at = ITERATIONS.findIndex((item) => item.id === larder.iteration.id)

  function step(by: number) {
    const next = ITERATIONS[(at + by + ITERATIONS.length) % ITERATIONS.length]
    set('it', next.id)
    window.scrollTo({ top: 0 })
  }

  // [ and ] step through the iterations; . folds the panel.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        typing(event.target) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return
      }
      if (event.key === '.') {
        setOpen((current) => !current)
      } else if (isLarder && (event.key === '[' || event.key === ']')) {
        step(event.key === ']' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const title = isLarder
    ? `Larder · ${String(at + 1).padStart(2, '0')} ${larder.iteration.label}`
    : version.label

  // Portalled to <body> so the page's own stacking (main animates in) never
  // lifts the guides or grain above the panel.
  return createPortal(
    <aside
      aria-label="Design tweaks"
      className="fixed bottom-4 left-4 z-[80] flex max-h-[calc(100dvh-2rem)] w-[min(20rem,calc(100vw-2rem))] flex-col rounded-xl bg-neutral-950/92 font-sans text-white shadow-[0_18px_50px_-12px_rgb(0_0_0/0.55)] ring-1 ring-white/10 backdrop-blur-md"
    >
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-11 flex-1 items-center justify-between rounded-xl px-4 text-left text-[13px] font-semibold"
        >
          <span className="truncate">Tweaks · {title}</span>
          <span aria-hidden="true" className="ml-3 text-white/60">
            {open ? '−' : '+'}
          </span>
        </button>
      </div>

      {open && (
        <div
          id={panelId}
          className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4"
        >
          <Segmented
            label="Version"
            options={VERSIONS.map((item) => item.id)}
            value={version.id}
            onChange={(id) => set('v', id)}
            name={(id) => VERSIONS.find((item) => item.id === id)!.label}
          />

          {isLarder ? (
            <>
              <div role="group" aria-label="Iteration">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className={heading.replace('mb-1.5 ', '')}>Iteration</p>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label="Previous iteration"
                      title="Previous ( [ )"
                      className="grid size-7 place-items-center rounded-md text-[13px] hover:bg-white/15"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label="Next iteration"
                      title="Next ( ] )"
                      className="grid size-7 place-items-center rounded-md text-[13px] hover:bg-white/15"
                    >
                      →
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/10 p-1">
                  {ITERATIONS.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.id === larder.iteration.id}
                      onClick={() => {
                        set('it', item.id)
                        window.scrollTo({ top: 0 })
                      }}
                      className="flex min-h-12 flex-col items-start justify-center rounded-md px-2 text-left transition-colors hover:bg-white/15 aria-pressed:bg-white aria-pressed:text-neutral-950"
                    >
                      <span className="text-[10px] tabular-nums opacity-60">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[12px] leading-tight font-medium">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] leading-snug text-white/60">
                  {larder.iteration.note}
                </p>
              </div>

              <Group title="Colour">
                <Swatches
                  label="Paper"
                  options={PAPERS}
                  value={larder.paper}
                  onChange={(id) => set('paper', id)}
                />
                <Swatches
                  label="Ink"
                  options={INKS}
                  value={larder.ink}
                  onChange={(id) => set('ink', id)}
                />
                <Swatches
                  label="Pencil"
                  options={ACCENTS}
                  value={larder.accent}
                  onChange={(id) => set('accent', id)}
                />
              </Group>

              <Group title="Type">
                <Slider
                  label="Fraunces weight"
                  value={larder.weight}
                  shown={String(larder.weight)}
                  min={300}
                  max={620}
                  step={10}
                  onChange={(value) => set('wght', value)}
                />
                <Slider
                  label="Softness"
                  value={larder.soft}
                  shown={String(larder.soft)}
                  min={0}
                  max={100}
                  step={5}
                  onChange={(value) => set('soft', value)}
                />
                <Slider
                  label="Type scale"
                  value={scale}
                  shown={`${scale.toFixed(2)}×`}
                  min={0.8}
                  max={1.2}
                  step={0.05}
                  onChange={(value) => set('scale', value)}
                />
              </Group>

              <Group title="Page">
                <Segmented
                  label="Density"
                  options={DENSITIES.map((item) => item.id)}
                  value={larder.density.id}
                  onChange={(id) => set('density', id)}
                  name={(id) => DENSITIES.find((item) => item.id === id)!.label}
                />
                <Segmented
                  label="Pencil mark"
                  options={MARKS}
                  value={larder.mark}
                  onChange={(value) => set('mark', value)}
                />
                <Segmented
                  label="Motion"
                  options={MOTIONS}
                  value={motion}
                  onChange={(value) => set('motion', value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Segmented
                    label="Grain"
                    options={['on', 'off'] as const}
                    value={grain ? 'on' : 'off'}
                    onChange={(value) =>
                      set('grain', value === 'on' ? null : 'off')
                    }
                  />
                  <Segmented
                    label="Guides"
                    options={['on', 'off'] as const}
                    value={larder.guides ? 'on' : 'off'}
                    onChange={(value) =>
                      set('guides', value === 'on' ? '' : null)
                    }
                  />
                </div>
              </Group>

              <div className="flex gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={resetLarder}
                  className="min-h-9 flex-1 rounded-md bg-white/10 text-[13px] font-medium hover:bg-white/20"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={copyLink}
                  className="min-h-9 flex-1 rounded-md bg-white/10 text-[13px] font-medium hover:bg-white/20"
                >
                  <span aria-live="polite">
                    {copied ? 'Copied' : 'Copy link'}
                  </span>
                </button>
              </div>
              <p className="text-[11px] text-white/45">
                <kbd>[</kbd> <kbd>]</kbd> step iterations · <kbd>.</kbd> fold
              </p>
            </>
          ) : (
            <>
              <p className="-mt-2 text-[12px] leading-snug text-white/60">
                {version.note}
              </p>
              <div role="radiogroup" aria-label="Accent">
                <p className={heading}>Accent · {accent.label}</p>
                <div className="flex gap-2">
                  {version.accents.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={item.id === accent.id}
                      aria-label={item.label}
                      onClick={() => set('accent', item.id)}
                      style={{ backgroundColor: Object.values(item.tokens)[0] }}
                      className="size-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-neutral-950 transition-shadow aria-checked:ring-white"
                    />
                  ))}
                </div>
              </div>
              <Slider
                label="Type scale"
                value={scale}
                shown={`${scale.toFixed(2)}×`}
                min={0.8}
                max={1.2}
                step={0.05}
                onChange={(value) => set('scale', value)}
              />
              <Segmented
                label="Motion"
                options={MOTIONS}
                value={motion}
                onChange={(value) => set('motion', value)}
              />
              <Segmented
                label="Grain"
                options={['on', 'off'] as const}
                value={grain ? 'on' : 'off'}
                onChange={(value) =>
                  set('grain', value === 'on' ? null : 'off')
                }
              />
            </>
          )}
        </div>
      )}
    </aside>,
    document.body,
  )
}
