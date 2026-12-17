import { describe, expect, it } from 'vitest'
import { seededRandom } from '../engine/random'
import { evaluateMissionDrop, findFreeSlots, formatRackAddress, generateMission, parseRackPalletId } from './missions'

describe('WMS missions', () => {
  it('formats and parses rack addresses consistently', () => {
    expect(formatRackAddress('9L', 3, 2, 0)).toBe('A09G · T04 · N2 · P1')
    expect(parseRackPalletId('9L-4-2-1')).toEqual({ rackId: '9L', bay: 3, level: 2, place: 0 })
    expect(parseRackPalletId('Q0-1')).toBeNull()
  })

  it('finds unoccupied rack slots reachable by the Cat. 3 mast', () => {
    const free = findFreeSlots()
    expect(free.length).toBeGreaterThan(50)
    expect(free.every((s) => s.level <= 2)).toBe(true)
  })

  it('generates valid receiving, restock, and shipping missions', () => {
    const rand = seededRandom(42)
    for (const preferredType of ['receiving', 'restock', 'shipping'] as const) {
      const m = generateMission({ preferredType, random: rand })
      expect(m).not.toBeNull()
      expect(m!.type).toBe(preferredType)
      expect(m!.status).toBe('pickup')
      expect(m!.toPos[1]).toBeLessThanOrEqual(3.01)
    }
  })

  it('evaluates mission drop accuracy and integrity', () => {
    const m = generateMission({ preferredType: 'receiving', random: seededRandom(7) })!
    expect(evaluateMissionDrop(m, 'OTHER', m.toPos, true)).toBe('other-pallet')
    expect(evaluateMissionDrop(m, m.palletId, m.toPos, false)).toBe('damaged')
    expect(evaluateMissionDrop(m, m.palletId, [m.toPos[0] + 5, m.toPos[1], m.toPos[2]], true)).toBe('wrong-place')
    expect(evaluateMissionDrop(m, m.palletId, m.toPos, true)).toBe('completed')
  })
})
