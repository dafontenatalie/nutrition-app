import type { ReactNode } from 'react'
import { ShapeBox, stackedPath } from '../../components/ui/JoinedShape'

const Caret = ({ up }: { up: boolean }) => (
  <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden className={up ? '' : 'rotate-180'}>
    <path d="M20.4 19.146L16 15.384L11.6 19.146L11.6 15.934L15.186 12.854L16.814 12.854L20.4 15.934L20.4 19.146Z" fill="currentColor" />
  </svg>
)

interface Props {
  title: string
  summary: string
  open: boolean
  /** dark = has food (filled block); outline = nothing logged yet. Only used when open. */
  tone: 'dark' | 'outline'
  onToggle: () => void
  children?: ReactNode
}

/**
 * A meal slot. Closed: one outlined row. Open: the header row and a body block joined by a
 * narrow bridge, so the two read as one shape with small notches at the sides.
 */
export function MealCard({ title, summary, open, tone, onToggle, children }: Props) {
  const dark = open && tone === 'dark'
  const header = (
    <button
      onClick={onToggle}
      aria-expanded={open}
      className={`flex h-[66px] w-full items-center justify-between gap-3 rounded-block pl-4 pr-1 text-left ${
        open ? '' : 'border border-ink'
      } ${dark ? 'text-[#fafaf8]' : 'text-ink'}`}
    >
      <span className="min-w-0 truncate text-body">{title}</span>
      <span className="flex shrink-0 items-center">
        <span className="tabular text-body">{summary}</span>
        <span className={dark ? 'text-lavender' : 'text-ink'}>
          <Caret up={open} />
        </span>
      </span>
    </button>
  )

  if (!open) {
    return (
      <section aria-label={title} className="rise">
        {header}
      </section>
    )
  }
  // Open: header and body drawn as one joined shape (exact Figma geometry, see JoinedShape).
  return (
    <section aria-label={title} className="rise">
      <ShapeBox tone={tone} path={(w, h) => stackedPath(w, h, 66, tone === 'outline' ? 0.5 : 0)}>
        {header}
        <div className={`mt-1 px-4 pt-6 pb-6 ${dark ? 'text-[#fafaf8]' : 'text-ink'}`}>{children}</div>
      </ShapeBox>
    </section>
  )
}
