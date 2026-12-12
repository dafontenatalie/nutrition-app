import type { ReactNode } from 'react'

interface Props {
  label: string
  value: string
  /** e.g. "/ 108 g" or "g" */
  unit?: string
  tone?: 'light' | 'dark'
  children?: ReactNode
}

/** Label above, big number below; optional bar underneath. */
export function StatTile({ label, value, unit, tone = 'light', children }: Props) {
  const muted = tone === 'dark' ? 'text-ink-muted-on-dark' : 'text-ink-muted'
  return (
    <div className="min-w-0 space-y-1.5">
      <p className={`text-label ${muted}`}>{label}</p>
      <p className="tabular truncate">
        <span className="text-[20px] leading-6 font-semibold">{value}</span>
        {unit && <span className={`text-label ${muted}`}> {unit}</span>}
      </p>
      {children}
    </div>
  )
}
