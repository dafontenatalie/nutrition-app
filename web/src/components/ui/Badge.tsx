import type { ReactNode } from 'react'

export function Badge({ children, tone = 'accent', uppercase = false }: { children: ReactNode; tone?: 'accent' | 'neutral'; uppercase?: boolean }) {
  return (
    <span
      className={`tabular inline-flex items-center rounded-full px-2.5 py-1 text-label ${uppercase ? 'uppercase tracking-wide' : ''} ${
        tone === 'accent' ? 'bg-accent-soft text-accent' : 'bg-line text-ink'
      }`}
    >
      {children}
    </span>
  )
}
