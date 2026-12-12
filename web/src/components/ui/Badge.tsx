import type { ReactNode } from 'react'

const TONE = {
  accent: 'bg-accent-soft text-accent',
  neutral: 'bg-line text-ink',
  /** on dark blocks: accent-on-dark fill, ink text (11:1) */
  onDark: 'bg-accent-on-dark text-ink',
}

export function Badge({ children, tone = 'accent', uppercase = false }: { children: ReactNode; tone?: keyof typeof TONE; uppercase?: boolean }) {
  return (
    <span className={`tabular inline-flex items-center rounded-full px-2.5 py-1 text-label ${uppercase ? 'uppercase tracking-wide' : ''} ${TONE[tone]}`}>
      {children}
    </span>
  )
}
