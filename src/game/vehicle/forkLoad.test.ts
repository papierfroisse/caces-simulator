import { describe, expect, it } from 'vitest'
import { axleAngle, overCapacity, pushReaction, weighLoad } from './forkLoad'
import { TRUCK } from './truckSpec'

const dt = 1 / 60

describe('weighLoad', () => {
  const settle = (measured: number, known: number | null) => {
    let kg = 0
    for (let i = 0; i < 60; i++) kg = weighLoad(kg, measured, known, dt)
    return kg
  }
  it('settles on the pallet mass despite solver noise', () => {
    expect(settle(810, 825)).toBe(825)
  })
  it('feels only part of a pallet still resting on the floor', () => {
    expect(settle(300, 825)).toBeCloseTo(300, 0)
  })
  it('forgets a load that has fallen off', () => {
    let kg = 825
    for (let i = 0; i < 60; i++) kg = weighLoad(kg, 0, null, dt)
    expect(kg).toBe(0)
  })
})

it('the relief valve opens above the capacity, not at it', () => {
  expect(overCapacity(TRUCK.ratedCapacity)).toBe(false)
  expect(overCapacity(TRUCK.ratedCapacity * 1.3)).toBe(true)
})

it('pushing slows the truck down but can never throw it backwards', () => {
  expect(pushReaction(100, 0, 4000, dt)).toBe(100)
  expect(pushReaction(1e6, 0, 400, dt)).toBeLessThan(500)
  expect(pushReaction(30, 825, 4000, dt)).toBe(0)
})

it('the rear axle follows the floor up to its stops', () => {
  expect(axleAngle(0.01)).toBeCloseTo(-0.01)
  expect(axleAngle(0.5)).toBe(-TRUCK.axleOscillation)
})
