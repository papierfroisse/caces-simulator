import { TRUCK } from './truckSpec'

/** s, filters the solver's frame-to-frame noise out of the weighed load */
const WEIGHING_TIME = 0.1
/** Within this share of a known mass, the load is taken as exactly that mass. */
const SETTLED = 0.08
/** Hydraulic relief valve: the mast refuses to lift more than this share of the rated capacity. */
const RELIEF_RATIO = 1.15

/** Weight resting on the forks, kg, from what the contacts measured during the last step. */
export function weighLoad(previous: number, measured: number, knownMass: number | null, dt: number): number {
  // Leaning on the backrest, a load rubs it downwards and weighs more on the blades than it does in all.
  const real = knownMass === null ? measured : Math.min(measured, knownMass)
  const weight = previous + (real - previous) * (1 - Math.exp(-dt / WEIGHING_TIME))
  if (knownMass !== null && Math.abs(weight - knownMass) < knownMass * SETTLED && measured > 0) return knownMass
  return weight < 1 ? 0 : weight
}

export const overCapacity = (loadKg: number) => loadKg > TRUCK.ratedCapacity * RELIEF_RATIO

/**
 * Impulse the truck gets back when its forks push something, N·s, along the push.
 * `carried` is already part of the truck's mass, so holding it back while braking is not a push.
 */
export function pushReaction(push: number, carriedKg: number, truckMomentum: number, dt: number): number {
  const inertia = carriedKg * 5 * dt
  return Math.min(Math.max(0, push - inertia), Math.max(0, truckMomentum) + 50)
}

/** Rear axle oscillation, rad: it follows the floor until it reaches its stops. Rolls the body stands on three points. */
export const axleAngle = (bodyRoll: number) =>
  Math.min(TRUCK.axleOscillation, Math.max(-TRUCK.axleOscillation, -bodyRoll))
