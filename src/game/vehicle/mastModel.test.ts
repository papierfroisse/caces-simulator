import { describe, expect, it } from 'vitest'
import { innerStageRise, maxForwardTilt, stepMast, stopAtLevel, type MastState } from './mastModel'
import { MAST } from './truckSpec'

const rest: MastState = { lift: 0, liftVelocity: 0, tilt: 0 }
const run = (state: MastState, command: { lift: number; tilt: number }, seconds: number, loadKg = 0) => {
  for (let t = 0; t < seconds; t += 1 / 60) state = stepMast(state, command, loadKg, 1 / 60)
  return state
}

describe('stepMast', () => {
  it('lifts at the data sheet speed, slower when laden', () => {
    expect(run(rest, { lift: 1, tilt: 0 }, 2).liftVelocity).toBeCloseTo(MAST.liftSpeed.unladen)
    expect(run(rest, { lift: 1, tilt: 0 }, 2, 2500).liftVelocity).toBeCloseTo(MAST.liftSpeed.laden)
  })

  it('stops at both ends of its travel', () => {
    const top = run(rest, { lift: 1, tilt: 0 }, 20)
    expect(top).toMatchObject({ lift: MAST.maxLift, liftVelocity: 0 })
    expect(run(top, { lift: -1, tilt: 0 }, 20).lift).toBe(0)
  })

  it('keeps tilt within limits', () => {
    const raised = { ...rest, lift: 1 }
    expect(run(raised, { lift: 0, tilt: 1 }, 5).tilt).toBeCloseTo(MAST.tiltBack)
    expect(run(raised, { lift: 0, tilt: -1 }, 5).tilt).toBeCloseTo(-MAST.tiltForward)
  })

  it('never pushes the fork tips through the floor', () => {
    expect(maxForwardTilt(0)).toBeLessThan(MAST.tiltForward)
    const tilted = run({ ...rest, lift: 1 }, { lift: 0, tilt: -1 }, 5)
    const lowered = run(tilted, { lift: -1, tilt: 0 }, 5)
    expect(-lowered.tilt).toBeCloseTo(maxForwardTilt(0))
  })
})

describe('innerStageRise', () => {
  it('stays put during free lift and reaches the extended height at full lift', () => {
    expect(innerStageRise(MAST.freeLift)).toBe(0)
    expect(MAST.loweredHeight + innerStageRise(MAST.maxLift)).toBeCloseTo(MAST.extendedHeight)
  })
})

describe('stopAtLevel', () => {
  const at = (tilt: number) => ({ lift: 1, liftVelocity: 0, tilt })
  it('stops at the horizontal from both sides, then lets go further', () => {
    expect(stopAtLevel(at(0.01), at(-0.01))).toEqual({ mast: at(0), stopped: true })
    expect(stopAtLevel(at(-0.01), at(0.01)).mast.tilt).toBe(0)
    expect(stopAtLevel(at(0), at(-0.01))).toEqual({ mast: at(-0.01), stopped: false })
  })
})
