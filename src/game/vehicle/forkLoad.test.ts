import { expect, it } from 'vitest'
import { axleAngle, overCapacity, transferWeight } from './forkLoad'
import { TRUCK } from './truckSpec'

it('the weight of a load passes to the forks gradually, then exactly', () => {
  const dt = 1 / 60
  let kg = transferWeight(0, 825, dt)
  expect(kg).toBeLessThan(200)
  for (let i = 0; i < 60; i++) kg = transferWeight(kg, 825, dt)
  expect(kg).toBe(825)
  for (let i = 0; i < 60; i++) kg = transferWeight(kg, 0, dt)
  expect(kg).toBe(0)
})

it('the relief valve opens above the capacity, not at it', () => {
  expect(overCapacity(TRUCK.ratedCapacity)).toBe(false)
  expect(overCapacity(TRUCK.ratedCapacity * 1.3)).toBe(true)
})

it('the rear axle follows the floor up to its stops', () => {
  expect(axleAngle(0.01)).toBeCloseTo(-0.01)
  expect(axleAngle(0.5)).toBe(-TRUCK.axleOscillation)
})
