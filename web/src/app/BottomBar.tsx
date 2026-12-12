export type NavItem = 'today' | 'week' | 'log' | 'chat'

const svg = (p: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
    {p}
  </svg>
)

/** Floating on the light frame: Chat (round) · Today | Week (segmented) · + (round). */
export function BottomBar({ active, onSelect }: { active: 'today' | 'week' | null; onSelect: (item: NavItem) => void }) {
  const round = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-white shadow-[0_6px_20px_rgba(17,24,26,0.18)]'
  return (
    <nav aria-label="Main" className="fixed inset-x-0 z-40 px-3" style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <button onClick={() => onSelect('chat')} aria-label="Chat" className={round}>
          {svg(
            <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
          )}
        </button>
        <div role="tablist" aria-label="View" className="flex h-14 flex-1 items-center rounded-full bg-ink p-1.5 shadow-[0_6px_20px_rgba(17,24,26,0.18)]">
          {(['today', 'week'] as const).map(k => (
            <button
              key={k}
              role="tab"
              aria-selected={active === k}
              onClick={() => onSelect(k)}
              className={`h-full flex-1 rounded-full text-label transition-colors ${active === k ? 'bg-accent-on-dark text-ink' : 'text-ink-muted-on-dark'}`}
            >
              {k === 'today' ? 'Today' : 'Week'}
            </button>
          ))}
        </div>
        <button onClick={() => onSelect('log')} aria-label="Log food" className={round}>
          {svg(<path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />)}
        </button>
      </div>
    </nav>
  )
}
