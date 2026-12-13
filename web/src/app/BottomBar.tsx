export type NavItem = 'today' | 'week' | 'library' | 'log' | 'chat'
export type Tab = 'today' | 'week' | 'library'

const svg = (p: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
    {p}
  </svg>
)
export const ChatIcon = () =>
  svg(<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />)

const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'library', label: 'Library' },
]

/** Floating on the frame: Today | Week | Library (segmented) · + (opens Add food; Chat is inside it). */
export function BottomBar({ active, onSelect }: { active: Tab | null; onSelect: (item: NavItem) => void }) {

  return (
    <nav aria-label="Main" className="fixed inset-x-0 z-40 px-3 font-ui" style={{ bottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <div role="tablist" aria-label="View" className="flex h-14 flex-1 items-center rounded-full glass-dark p-1.5">
          {TABS.map(t => (
            <button
              key={t.key}
              role="tab"
              aria-selected={active === t.key}
              onClick={() => onSelect(t.key)}
              className={`h-full flex-1 rounded-full text-label transition-colors ${active === t.key ? 'bg-accent-on-dark text-ink' : 'text-ink-muted-on-dark'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => onSelect('log')}
          aria-label="Add food"
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full glass-dark text-white`}
        >
          {svg(<path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />)}
        </button>
      </div>
    </nav>
  )
}
