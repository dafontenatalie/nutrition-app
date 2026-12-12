import { useEffect, useRef, useState } from 'react'

export type NavItem = 'today' | 'week' | 'diary' | 'log' | 'chat'
export type Tab = 'today' | 'week' | 'diary'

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
  { key: 'diary', label: 'Diary' },
]

/** Floating on the frame: Today | Week | Diary (segmented) · + (opens Chat or Add food). */
export function BottomBar({ active, onSelect }: { active: Tab | null; onSelect: (item: NavItem) => void }) {
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    const onDown = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    menuRef.current?.querySelector('button')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [menu])

  const choose = (item: 'chat' | 'log') => {
    setMenu(false)
    onSelect(item)
  }
  const shadow = 'shadow-[0_6px_20px_rgba(17,24,26,0.18)]'

  return (
    <nav aria-label="Main" className="fixed inset-x-0 z-40 px-3 font-ui" style={{ bottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <div role="tablist" aria-label="View" className="flex h-14 flex-1 items-center rounded-full bg-ink p-1.5">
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
        <div ref={menuRef} className="relative">
          {menu && (
            <div role="menu" aria-label="Log" className="absolute right-0 bottom-[68px] flex w-44 flex-col gap-2">
              <button role="menuitem" onClick={() => choose('chat')} className={`flex h-12 items-center gap-2 rounded-full bg-ink pr-5 pl-4 text-label text-white ${shadow}`}>
                <ChatIcon /> Chat
              </button>
              <button role="menuitem" onClick={() => choose('log')} className={`flex h-12 items-center gap-2 rounded-full bg-accent-on-dark pr-5 pl-4 text-label text-ink ${shadow}`}>
                {svg(<path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />)} Add food
              </button>
            </div>
          )}
          <button
            onClick={() => setMenu(m => !m)}
            aria-label={menu ? 'Close log menu' : 'Log: chat or add food'}
            aria-expanded={menu}
            aria-haspopup="menu"
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-white ${shadow}`}
          >
            <span className={`transition-transform ${menu ? 'rotate-45' : ''}`}>{svg(<path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />)}</span>
          </button>
        </div>
      </div>
    </nav>
  )
}
