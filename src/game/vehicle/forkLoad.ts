import { TRUCK } from './truckSpec'

/** s, time for the weight of a load to pass from its support to the forks, or back */
const TRANSFER_TIME = 0.1
/** Hydraulic relief valve: the mast refuses to lift more than this share of the rated capacity. */
const RELIEF_RATIO = 1.15

/** Weight on the forks, kg. Never jumps, which would jolt the suspension. */
export function transferWeight(previous: number, target: number, dt: number): number {
  const weight = previous + (target - previous) * (1 - Math.exp(-dt / TRANSFER_TIME))
  return Math.abs(weight - target) < 1 ? target : weight
}

export const overCapacity = (loadKg: number) => loadKg > TRUCK.ratedCapacity * RELIEF_RATIO

/** Rear axle oscillation, rad: it follows the floor until it reaches its stops. Rolls the body stands on three points. */
export const axleAngle = (bodyRoll: number) =>
  Math.min(TRUCK.axleOscillation, Math.max(-TRUCK.axleOscillation, -bodyRoll))
