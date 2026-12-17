import { describe, expect, it } from 'vitest'
import { PALLET } from '../world/palletSpec'
import { assessEngagement, deckGap } from './engagement'

/** Pallet on the floor, forks fully lowered (blade at 70 mm), against the heel. */
const seated = { x: 0, y: -0.07, z: PALLET.length / 2, yaw: 0 }

describe('assessEngagement', () => {
  it('accepts a pallet seated against the fork heel', () => {
    expect(assessEngagement(seated)).toBe('ready')
    expect(deckGap(seated)).toBeCloseTo(0.03)
  })

  it('accepts the four sides of the pallet', () => {
    expect(assessEngagement({ ...seated, yaw: Math.PI })).toBe('ready')
    expect(assessEngagement({ ...seated, yaw: -Math.PI / 2, z: PALLET.width / 2 })).toBe('ready')
  })

  it('refuses a pallet that is only half engaged', () => {
    expect(assessEngagement({ ...seated, z: seated.z + 0.5 })).toBe('partial')
  })

  it('ignores pallets out of reach, off-centre, crooked or at another height', () => {
    expect(assessEngagement({ ...seated, z: seated.z + 1.3 })).toBe('away')
    expect(assessEngagement({ ...seated, x: 0.1 })).toBe('away')
    expect(assessEngagement({ ...seated, yaw: 0.2 })).toBe('away')
    expect(assessEngagement({ ...seated, y: -0.5 })).toBe('away')
  })
})
