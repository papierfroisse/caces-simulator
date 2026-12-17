import { describe, expect, it } from 'vitest'
import { MAST, FORKS } from '../vehicle/truckSpec'
import { PALLET, PALLETS, goodsHeight } from './palletSpec'
import { aboveSlot, RACK, RACKS, slotPose, storedLevel, TARGET_SLOT } from './rackSpec'

describe('racks', () => {
  it('finds every slot of every rack again', () => {
    for (const rack of RACKS)
      for (let bay = 0; bay < rack.bays; bay++)
        for (const level of [0, 1, 2]) {
          const [x, y, z] = slotPose(rack, bay, level, 2).position
          expect(storedLevel(x, y, z)).toEqual({ rack: rack.id, level })
        }
  })

  it('does not count a pallet in the aisle, hanging out or between two levels', () => {
    const [x, y, z] = slotPose(RACKS[0], 1, 1, 1).position
    expect(storedLevel(x, y, z - 3)).toBeNull()
    expect(storedLevel(x, y, z - 0.3)).toBeNull()
    expect(storedLevel(x, y + 0.5, z)).toBeNull()
  })

  it('says when a carried pallet can be lowered onto the beams', () => {
    const [x, y, z] = slotPose(RACKS[0], 1, 2, 1).position
    expect(aboveSlot(x, y + 0.2, z + 0.08)).toBe(true)
    expect(aboveSlot(x, y + 0.2, z + 0.14)).toBe(false)
    expect(aboveSlot(x, y - 0.1, z)).toBe(false)
  })

  it('keeps the target free, within reach of the mast', () => {
    const { rack, bay, level, place } = TARGET_SLOT
    const target = slotPose(rack, bay, level, place).position
    expect(PALLETS.some((p) => Math.hypot(...p.position.map((v, i) => v - target[i])) < 0.5)).toBe(false)
    expect(FORKS.loweredTop + MAST.maxLift).toBeGreaterThan(RACK.levels[2] + PALLET.entryTop + 0.1)
  })

  it('stores loads that fit under the next beam', () => {
    const clear = RACK.levels[2] - RACK.levels[1] - RACK.beamHeight
    for (const p of PALLETS) expect(PALLET.height + goodsHeight(p)).toBeLessThan(clear - 0.15)
  })
})
