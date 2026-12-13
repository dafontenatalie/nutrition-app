import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Background shapes from the Figma "Union" layers, rebuilt as paths for any size so the curves
 * stay exact (no scaling). Corner radius 24, gap 4.
 */

/** Two tiles side by side joined at the middle by a smooth neck (Consumed + Burned). */
export function sideBySidePath(w: number, h: number): string {
  const c = w / 2
  const top = `M${c - 26} 0C${c - 15.505} 0 ${c - 6.584} 6.736 ${c - 3.323} 16.12C${c - 2.823} 17.56 ${c - 1.524} 18.623 ${c} 18.623C${c + 1.524} 18.623 ${c + 2.823} 17.56 ${c + 3.323} 16.12C${c + 6.584} 6.736 ${c + 15.505} 0 ${c + 26} 0`
  const right = `H${w - 24}C${w - 10.745} 0 ${w} 10.745 ${w} 24V${h - 24}C${w} ${h - 10.745} ${w - 10.745} ${h} ${w - 24} ${h}`
  const bottom = `H${c + 26}C${c + 15.505} ${h} ${c + 6.584} ${h - 6.736} ${c + 3.323} ${h - 16.12}C${c + 2.823} ${h - 17.56} ${c + 1.524} ${h - 18.623} ${c} ${h - 18.623}C${c - 1.524} ${h - 18.623} ${c - 2.823} ${h - 17.56} ${c - 3.323} ${h - 16.12}C${c - 6.584} ${h - 6.736} ${c - 15.505} ${h} ${c - 26} ${h}`
  const left = `H24C10.745 ${h} 0 ${h - 10.745} 0 ${h - 24}V24C0 10.745 10.745 0 24 0Z`
  return top + right + bottom + left
}

/**
 * A header (height `head`) stacked on a body, 4px apart, joined except for small notches at the sides.
 * Works at any height so it can animate: at `head` or less it is just the rounded header row; as the
 * body grows the notches open and the body's corners round up to the full radius.
 */
export function stackedPath(w: number, h: number, head: number, i = 0): string {
  // i insets the outline by half a stroke so a 1px border is not clipped
  const L = i, R = w - i, T = i, B = h - i
  const r = 24
  const arc = (rad: number, x: number, y: number) => `A${rad} ${rad} 0 0 1 ${x} ${y}`
  // Until the body has room for its rounded corners, draw one rounded card (no stray notch "feet").
  if (h <= head + 4 + 2 * r) {
    const rr = Math.min(r, (B - T) / 2)
    return `M${L + rr} ${T}H${R - rr}${arc(rr, R, T + rr)}V${B - rr}${arc(rr, R - rr, B)}H${L + rr}${arc(rr, L, B - rr)}V${T + rr}${arc(rr, L + rr, T)}Z`
  }
  const y1 = head - i, y2 = head + 4 + i, mid = head + 2
  const rb = r
  return [
    `M${L + r} ${T}H${R - r}${arc(r, R, T + r)}V${y1 - r}${arc(r, R - r, y1)}`, // header right side
    `H${R - 30}C${R - 31.105} ${y1} ${R - 32} ${mid - 1.105} ${R - 32} ${mid}C${R - 32} ${mid + 1.105} ${R - 31.105} ${y2} ${R - 30} ${y2}`, // right notch
    `H${R - rb}${arc(rb, R, y2 + rb)}V${B - rb}${arc(rb, R - rb, B)}H${L + rb}${arc(rb, L, B - rb)}V${y2 + rb}${arc(rb, L + rb, y2)}`, // body
    `H${L + 30}C${L + 31.105} ${y2} ${L + 32} ${mid + 1.105} ${L + 32} ${mid}C${L + 32} ${mid - 1.105} ${L + 31.105} ${y1} ${L + 30} ${y1}`, // left notch
    `H${L + r}${arc(r, L, y1 - r)}V${T + r}${arc(r, L + r, T)}Z`, // header left side
  ].join('')
}

/** Draws `path(w, h)` behind the children, re-measured whenever the box resizes. */
export function ShapeBox({
  path,
  tone,
  filled,
  className = '',
  children,
}: {
  path: (w: number, h: number) => string
  tone: 'dark' | 'outline'
  /** Outline + fill that fades in/out (for shapes that switch between outline and dark). Overrides tone. */
  filled?: boolean
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className={`relative ${className}`}>
      {size && size.w > 0 && (
        <svg aria-hidden className="pointer-events-none absolute inset-0" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}>
          {filled === undefined ? (
            <path d={path(size.w, size.h)} className={tone === 'dark' ? 'fill-ink' : 'fill-none stroke-ink'} strokeWidth={1} />
          ) : (
            <path
              d={path(size.w, size.h)}
              className="fill-ink stroke-ink transition-[fill-opacity] duration-300 ease-out motion-reduce:transition-none"
              fillOpacity={filled ? 1 : 0}
              strokeWidth={1}
            />
          )}
        </svg>
      )}
      <div className="relative">{children}</div>
    </div>
  )
}
