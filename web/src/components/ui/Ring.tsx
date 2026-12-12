import type { ReactNode } from 'react'

interface Props {
  value: number
  target: number | null
  color: string
  size?: number
  stroke?: number
  children?: ReactNode
  label: string
}

/** Progress ring. Turns the "over" colour past 100 % (with a small grace of 5 %). */
export function Ring({ value, target, color, size = 72, stroke = 7, children, label }: Props) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = target && target > 0 ? value / target : 0
  const over = pct > 1.05
  const dash = c * Math.min(pct, 1)
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={target ? `${label}: ${Math.round(value)} of ${Math.round(target)}` : `${label}: ${Math.round(value)}, no target`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        {dash > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? 'var(--color-over)' : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          style={{ transition: 'stroke-dasharray 400ms ease' }}
        />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}
