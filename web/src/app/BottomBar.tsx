export type NavItem = 'today' | 'log' | 'chat' | 'settings'

const Icon = {
  today: (
    <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  ),
  chat: (
    <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16h0A2 2 0 0 1 5 14z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
}

const svg = (p: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
    {p}
  </svg>
)

/** Floating pill: Today · Log (+) · Chat · Settings. */
export function BottomBar({ active, onSelect }: { active: 'today' | 'settings'; onSelect: (item: NavItem) => void }) {
  const item = (key: 'today' | 'chat' | 'settings', label: string) => (
    <button
      onClick={() => onSelect(key)}
      aria-label={label}
      aria-current={active === key ? 'page' : undefined}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
        active === key ? 'bg-surface text-ink' : 'text-ink-muted-on-dark hover:text-white'
      }`}
    >
      {svg(Icon[key])}
    </button>
  )
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 z-40 flex justify-center px-5"
      style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-3 rounded-full bg-ink px-3 py-2 shadow-[0_8px_24px_rgba(17,24,26,0.18)]">
        {item('today', 'Today')}
        <button
          onClick={() => onSelect('log')}
          aria-label="Log food"
          className="-my-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white ring-4 ring-bg"
        >
          {svg(Icon.plus)}
        </button>
        {item('chat', 'Chat')}
        {item('settings', 'Settings')}
      </div>
    </nav>
  )
}
