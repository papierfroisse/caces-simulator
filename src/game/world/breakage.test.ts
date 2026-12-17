import { describe, expect, it } from 'vitest'
import { BREAKING_SPEED, breakPallet, impact } from './breakage'
import { WOOD_PIECES, WOOD_DENSITY, PALLET, cartonPositions, type WoodPiece } from './palletSpec'
import { seededRandom } from '../engine/random'

const still = { linear: { x: 0, y: 0, z: 0 }, angular: { x: 0, y: 0, z: 0 } }
const falling = (y: number) => ({ ...still, linear: { x: 0, y, z: 0 } })
const volume = (pieces: WoodPiece[]) => pieces.reduce((s, { size: [x, y, z] }) => s + x * y * z, 0)
const dt = 1 / 60

describe('impact', () => {
  it('ignores free fall', () => {
    expect(impact(falling(-2), falling(-2 - 9.81 * dt), [[0.4, -0.5, 0.6]], dt).speed).toBeCloseTo(0)
  })

  it('measures a landing, and tells which corner hit when it tips over', () => {
    expect(impact(falling(-4), still, [[0, 0, 0]], dt).speed).toBeCloseTo(4.16, 1)
    const tipping = { ...still, angular: { x: 3, y: 0, z: 0 } }
    expect(impact(tipping, still, [[0, 0, 0], [0, 1, 0]], dt).index).toBe(1)
  })
})

describe('breakPallet', () => {
  const corner = [0.4, 0, 0.6] as const

  it('loses a few timbers near a moderate hit and keeps its frame', () => {
    const { frame, loose } = breakPallet(BREAKING_SPEED.wood + 0.5, corner, seededRandom(3))
    expect(frame.length).toBeGreaterThan(8)
    expect(loose.length).toBeGreaterThan(0)
  })

  it('breaks more from the second rack level', () => {
    const count = (speed: number) => {
      const random = seededRandom(7)
      return Array.from({ length: 40 }, () => breakPallet(speed, corner, random).frame.length).reduce((a, b) => a + b) / 40
    }
    expect(count(7.7)).toBeLessThan(count(3.8) - 4)
  })

  it('neither loses nor creates wood, apart from the saw-width of the snaps', () => {
    const { frame, loose } = breakPallet(6, corner, seededRandom(9))
    expect(volume([...frame, ...loose]) / volume([...WOOD_PIECES])).toBeGreaterThan(0.97)
  })
})

it('a pallet weighs 25 kg and its cartons stay within its edges', () => {
  expect(volume([...WOOD_PIECES]) * WOOD_DENSITY).toBeCloseTo(PALLET.mass)
  for (const [x, , z] of cartonPositions(4)) {
    expect(Math.abs(x) + 0.2).toBeLessThanOrEqual(0.4001)
    expect(Math.abs(z) + 0.2).toBeLessThanOrEqual(0.6001)
  }
})
