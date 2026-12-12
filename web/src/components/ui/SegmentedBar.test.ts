import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SegmentedBar } from './SegmentedBar'

const filled = (value: number, max: number, segments = 20) =>
  (renderToStaticMarkup(createElement(SegmentedBar, { value, max, unit: 'kcal', label: 'x', segments })).match(/seg-filled/g) ?? []).length

describe('SegmentedBar', () => {
  it('is never full below the target', () => {
    expect(filled(78, 80)).toBe(19)
    expect(filled(32.2, 33, 10)).toBe(9)
  })
  it('shows at least one segment once anything is logged', () => expect(filled(1, 1480)).toBe(1))
  it('is empty at zero and full at or over target', () => {
    expect(filled(0, 100)).toBe(0)
    expect(filled(100, 100)).toBe(20)
    expect(filled(220, 100)).toBe(20)
  })
  it('over target adds a neutral +x badge, nothing when under', () => {
    expect(renderToStaticMarkup(createElement(SegmentedBar, { value: 220, max: 100, unit: 'kcal', label: 'x' }))).toContain('+120 kcal')
    expect(renderToStaticMarkup(createElement(SegmentedBar, { value: 90, max: 100, unit: 'kcal', label: 'x' }))).not.toContain('+')
  })
})
