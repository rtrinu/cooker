import { useId, useState } from 'react'
import { VERSIONS } from './themes'
import type { Motion, Tweaks } from './useTweaks'

const MOTIONS: Motion[] = ['off', 'calm', 'lively']

// Tooling chrome, not part of any design: fixed neutral colours so it reads
// the same over every version.
const chip =
  'min-h-9 flex-1 rounded-md px-2 text-[13px] font-medium transition-colors aria-pressed:bg-white aria-pressed:text-neutral-950 hover:bg-white/15'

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
      <p className="mb-1.5 text-[11px] uppercase tracking-[0.08em] text-white/50">
        {label}
      </p>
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

export default function TweakPanel({
  tweaks,
  set,
}: {
  tweaks: Tweaks
  set: (key: string, value: string | null) => void
}) {
  const [open, setOpen] = useState(true)
  const panelId = useId()
  const scaleId = useId()
  const { version, accent, scale, motion, grain } = tweaks

  return (
    <aside
      aria-label="Design tweaks"
      className="fixed bottom-4 left-4 z-[80] w-[min(19rem,calc(100vw-2rem))] rounded-xl bg-neutral-950/92 font-sans text-white shadow-[0_18px_50px_-12px_rgb(0_0_0/0.55)] ring-1 ring-white/10 backdrop-blur-md"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 w-full items-center justify-between rounded-xl px-4 text-[13px] font-semibold"
      >
        Tweaks · {version.label}
        <span aria-hidden="true" className="text-white/60">
          {open ? '−' : '+'}
        </span>
      </button>

      {open && (
        <div id={panelId} className="space-y-4 px-4 pb-4">
          <Segmented
            label="Version"
            options={VERSIONS.map((item) => item.id)}
            value={version.id}
            onChange={(id) => set('v', id)}
            name={(id) => VERSIONS.find((item) => item.id === id)!.label}
          />
          <p className="-mt-2 text-[12px] leading-snug text-white/60">
            {version.note}
          </p>

          <div role="radiogroup" aria-label="Accent">
            <p className="mb-1.5 text-[11px] uppercase tracking-[0.08em] text-white/50">
              Accent · {accent.label}
            </p>
            <div className="flex gap-2">
              {version.accents.map((item) => {
                const colour = Object.values(item.tokens)[0]
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={item.id === accent.id}
                    aria-label={item.label}
                    onClick={() => set('accent', item.id)}
                    style={{ backgroundColor: colour }}
                    className="size-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-neutral-950 transition-shadow aria-checked:ring-white"
                  />
                )
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor={scaleId}
              className="mb-1.5 flex justify-between text-[11px] uppercase tracking-[0.08em] text-white/50"
            >
              Type scale{' '}
              <span className="tabular-nums">{scale.toFixed(2)}×</span>
            </label>
            <input
              id={scaleId}
              type="range"
              min={0.8}
              max={1.2}
              step={0.05}
              value={scale}
              onChange={(event) => set('scale', event.target.value)}
              className="w-full accent-white"
            />
          </div>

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
            onChange={(value) => set('grain', value === 'on' ? null : 'off')}
          />
        </div>
      )}
    </aside>
  )
}
