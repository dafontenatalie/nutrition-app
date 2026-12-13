import { useEffect, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Bottom sheet on mobile, centred card on wider screens: soft lavender glow, glass close button. */
export function Sheet({ title, onClose, children, footer }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="sheet-backdrop absolute inset-0 bg-black/40" aria-label="Close" onClick={onClose} tabIndex={-1} />
      <div className="sheet-panel relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[32px] bg-bg shadow-[0_-8px_40px_rgba(8,31,37,0.18)] sm:max-w-md sm:rounded-[32px]">
        {/* lavender glow behind the header, as on the other screens */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-24 size-[420px] rounded-full"
          style={{ background: 'radial-gradient(closest-side, var(--glow), rgb(255 255 255 / 0))' }}
        />
        <div className="relative flex items-center justify-between gap-3 border-b border-ink/10 px-6 pt-5 pb-4">
          <h2 className="min-w-0 truncate text-title">{title}</h2>
          <button onClick={onClose} aria-label="Close sheet" className="relative -mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink before:absolute before:size-9 before:rounded-full before:glass-light [&>svg]:relative">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
          </button>
        </div>
        <div className="relative flex-1 overflow-y-auto px-6 pt-5 pb-3">{children}</div>
        {footer && <div className="relative px-6 pt-3 pb-4 pb-safe">{footer}</div>}
      </div>
    </div>
  )
}
