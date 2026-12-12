import { Ring } from '../../components/ui/Ring'
import { fmt } from '../../lib/nutrition'
import type { Macros } from '../../lib/types'

interface Props {
  eaten: Macros
  target: Macros | null
}

const MACROS = [
  { key: 'protein_g', label: 'Protein', color: 'var(--color-protein)' },
  { key: 'carbs_g', label: 'Carbs', color: 'var(--color-carbs)' },
  { key: 'fat_g', label: 'Fat', color: 'var(--color-fat)' },
] as const

export function MacroRings({ eaten, target }: Props) {
  const left = target ? target.kcal - eaten.kcal : null
  return (
    <section className="rounded-2xl bg-surface p-4">
      <div className="flex items-center justify-center">
        <Ring value={eaten.kcal} target={target?.kcal ?? null} color="var(--color-kcal)" size={168} stroke={14} label="Calories">
          {left === null ? (
            <>
              <span className="tabular text-3xl font-semibold">{fmt(eaten.kcal)}</span>
              <span className="text-xs text-muted">kcal eaten</span>
            </>
          ) : (
            <>
              <span className={`tabular text-3xl font-semibold ${left < 0 ? 'text-over' : ''}`}>{fmt(Math.abs(left))}</span>
              <span className="text-xs text-muted">{left < 0 ? 'kcal over' : 'kcal left'}</span>
              <span className="tabular mt-0.5 text-[11px] text-muted">
                {fmt(eaten.kcal)} / {fmt(target!.kcal)}
              </span>
            </>
          )}
        </Ring>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {MACROS.map(m => (
          <div key={m.key} className="flex flex-col items-center">
            <Ring value={eaten[m.key]} target={target?.[m.key] ?? null} color={m.color} size={64} stroke={6} label={m.label}>
              <span className="tabular text-sm font-semibold">{fmt(eaten[m.key])}</span>
            </Ring>
            <span className="mt-1 text-xs font-medium">{m.label}</span>
            <span className="tabular text-[11px] text-muted">{target ? `of ${fmt(target[m.key])} g` : 'g'}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
