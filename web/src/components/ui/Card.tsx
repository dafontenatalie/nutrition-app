import type { CSSProperties, ReactNode } from 'react'

interface Props {
  tone?: 'light' | 'dark'
  className?: string
  children: ReactNode
  /** Index for the staggered rise-in. */
  index?: number
  label?: string
}

export function Card({ tone = 'light', className = '', children, index = 0, label }: Props) {
  const style: CSSProperties = { animationDelay: `${index * 40}ms` }
  return (
    <section
      aria-label={label}
      style={style}
      className={`rise rounded-card p-5 ${tone === 'dark' ? 'bg-ink text-white' : 'bg-surface text-ink'} ${className}`}
    >
      {children}
    </section>
  )
}
