import { describe, expect, it } from 'vitest'
import { canLift, drainBattery, powerWatts } from './batteryModel'

const still = { speed: 0, acceleration: 0, liftVelocity: 0, loadKg: 0 }

describe('battery', () => {
  it('drains faster when driving, lifting and carrying', () => {
    const idle = powerWatts(still)
    expect(powerWatts({ ...still, speed: 5 })).toBeGreaterThan(idle)
    expect(powerWatts({ ...still, liftVelocity: 0.4, loadKg: 1000 })).toBeGreaterThan(powerWatts({ ...still, liftVelocity: 0.4 }))
  })

  it('recovers energy when braking', () => {
    expect(powerWatts({ ...still, speed: 5, acceleration: -4 })).toBeLessThan(0)
  })

  it('lowering costs no lift energy', () => {
    expect(powerWatts({ ...still, liftVelocity: -0.5, loadKg: 1000 })).toBe(powerWatts({ ...still, loadKg: 1000 }))
  })

  it('lasts several hours of driving, like the real one', () => {
    let charge = 1
    for (let hour = 0; hour < 4; hour++) charge = drainBattery(charge, { ...still, speed: 5 }, 3600)
    expect(charge).toBeGreaterThan(0.2)
    expect(charge).toBeLessThan(0.7)
  })

  it('blocks lifting at 80 % discharge', () => {
    expect(canLift(0.21)).toBe(true)
    expect(canLift(0.2)).toBe(false)
  })
})
