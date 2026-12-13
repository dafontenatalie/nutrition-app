import { useRef, type ReactNode } from 'react'
import { ShapeBox, stackedPath } from '../../components/ui/JoinedShape'

const Caret = ({ up }: { up: boolean }) => (
  <svg
    viewBox="0 0 32 32"
    width="32"
    height="32"
    aria-hidden
    className={`transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${up ? '' : 'rotate-180'}`}
  >
    <path d="M20.4 19.146L16 15.384L11.6 19.146L11.6 15.934L15.186 12.854L16.814 12.854L20.4 15.934L20.4 19.146Z" fill="currentColor" />
  </svg>
)

const HEAD = 66
/** Ease-out with a soft landing; the same curve for height, fill and content so they move as one. */
const EASE = 'ease-[cubic-bezier(0.2,0.8,0.2,1)]'

interface Props {
  title: string
  summary: string
  open: boolean
  /** dark = the meal of the moment (filled block when open); outline = the others. */
  tone: 'dark' | 'outline'
  onToggle: () => void
  children?: ReactNode
}

/**
 * A meal slot drawn as one shape: the header row, and when open a body joined to it by a narrow
 * bridge (small notches at the sides). Opening animates the height, the shape follows it, the dark
 * fill fades in, the caret turns and the content slides up into place.
 */
export function MealCard({ title, summary, open, tone, onToggle, children }: Props) {
  const dark = open && tone === 'dark'
  // Re-key the body each time it opens so the bars inside replay their fill animation.
  const opens = useRef(0)
  const wasOpen = useRef(open)
  if (open && !wasOpen.current) opens.current++
  wasOpen.current = open

  return (
    <section aria-label={title} className="rise">
      <ShapeBox tone={tone} filled={dark} path={(w, h) => stackedPath(w, h, HEAD, 0.5)}>
        <button
          onClick={onToggle}
          aria-expanded={open}
          className={`flex h-[66px] w-full items-center justify-between gap-3 rounded-block pl-4 pr-1 text-left transition-colors duration-300 motion-reduce:transition-none ${
            dark ? 'text-[#fafaf8]' : 'text-ink'
          }`}
        >
          <span className="min-w-0 truncate text-body">{title}</span>
          <span className="flex shrink-0 items-center">
            <span className="tabular text-body">{summary}</span>
            <span className={`transition-colors duration-300 motion-reduce:transition-none ${dark ? 'text-lavender' : 'text-ink'}`}>
              <Caret up={open} />
            </span>
          </span>
        </button>

        {/* Height animates via grid rows 0fr → 1fr; closed content is inert (no focus, hidden from AT). */}
        <div
          className={`grid transition-[grid-template-rows] duration-[380ms] ${EASE} motion-reduce:transition-none`}
          style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
          inert={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              key={opens.current}
              className={`mt-1 px-4 pt-6 pb-6 transition-[opacity,transform] ${EASE} motion-reduce:transition-none ${
                open ? 'translate-y-0 opacity-100 delay-75 duration-300' : '-translate-y-2 opacity-0 duration-150'
              } ${dark ? 'text-[#fafaf8]' : 'text-ink'}`}
            >
              {children}
            </div>
          </div>
        </div>
      </ShapeBox>
    </section>
  )
}
