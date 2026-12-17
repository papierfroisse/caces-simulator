import { describe, expect, it } from 'vitest'
import { drawDefects, gradeInspection, INSPECTION_POINTS } from './inspection'

describe('drawDefects', () => {
  it('draws 0, 1 or 2 distinct defects', () => {
    expect(drawDefects(() => 0.1)).toHaveLength(0)
    expect(drawDefects(() => 0.5)).toHaveLength(1)
    const two = drawDefects(() => 0.99)
    expect(new Set(two).size).toBe(2)
  })
})

describe('gradeInspection', () => {
  const allOk = Object.fromEntries(INSPECTION_POINTS.map((p) => [p.id, 'ok' as const]))

  it('clears a sound truck', () => {
    expect(gradeInspection(allOk, [])).toEqual({ found: [], missed: [], falseAlarms: [], truckUsable: true })
  })

  it('separates found, missed and wrongly reported defects', () => {
    const report = gradeInspection({ ...allOk, tyres: 'defect', horn: 'defect' }, ['tyre-damaged', 'oil-stain'])
    expect(report.found.map((p) => p.id)).toEqual(['tyres'])
    expect(report.missed.map((p) => p.id)).toEqual(['floor'])
    expect(report.falseAlarms.map((p) => p.id)).toEqual(['horn'])
    expect(report.truckUsable).toBe(false)
  })
})
