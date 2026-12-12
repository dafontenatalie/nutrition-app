import type { CSSProperties, ReactNode } from 'react'

interface Props {
  /** dark = data/hero block; outline = list/row block on the light frame; light = filled white. */
  tone?: 'dark' | 'outline' | 'light'
  className?: string
  children: ReactNode
  /** Index for the staggered rise-in. */
  index?: number
  label?: string
}

const TONE = {
  dark: 'bg-ink text-white',
  outline: 'border border-line text-ink',
  light: 'bg-surface text-ink',
}

export function Card({ tone = 'dark', className = '', children, index = 0, label }: Props) {
  const style: CSSProperties = { animationDelay: `${index * 40}ms` }
  return (
    <section aria-label={label} style={style} className={`rise rounded-card p-5 ${TONE[tone]} ${className}`}>
      {children}
    </section>
  )
}
