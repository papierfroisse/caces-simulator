import { describe, expect, it } from 'vitest'
import type { DriveInput } from '../input/keyboard'
import { buildCarConfig, kmhToMs, msToKmh, rearWheelAngle, resolveDriveCommand, steerLimit, stepSteering } from './driveModel'
import { TRUCK } from './truckSpec'

const keys = (patch: Partial<DriveInput> = {}): DriveInput => ({
  forward: false,
  backward: false,
  left: false,
  right: false,
  brake: false,
  raise: false,
  lower: false,
  tiltBack: false,
  tiltForward: false,
  reachOut: false,
  reachIn: false,
  ...patch,
})

describe('resolveDriveCommand', () => {
  it('drives forward and backward from standstill', () => {
    expect(resolveDriveCommand(keys({ forward: true }), 0)).toMatchObject({ forward: true, backward: false, brake: false })
    expect(resolveDriveCommand(keys({ backward: true }), 0)).toMatchObject({ forward: false, backward: true, brake: false })
  })

  it('brakes before changing direction, both ways', () => {
    expect(resolveDriveCommand(keys({ backward: true }), 3)).toMatchObject({ backward: false, brake: true })
    expect(resolveDriveCommand(keys({ forward: true }), -3)).toMatchObject({ forward: false, brake: true })
  })

  it('brake key wins over throttle', () => {
    expect(resolveDriveCommand(keys({ forward: true, brake: true }), 2)).toMatchObject({ forward: false, brake: true })
  })

  it('coasts when keys are released, then holds once almost stopped', () => {
    expect(resolveDriveCommand(keys(), 2).brake).toBe(false)
    expect(resolveDriveCommand(keys(), 0.1).brake).toBe(true)
  })

  it('cancels out opposite keys', () => {
    expect(resolveDriveCommand(keys({ forward: true, backward: true }), 2)).toMatchObject({
      forward: false,
      backward: false,
    })
  })
})

describe('steerLimit', () => {
  it('gives full lock at low speed and less at high speed, same in reverse', () => {
    expect(steerLimit(0)).toBe(1)
    expect(steerLimit(6)).toBeLessThan(steerLimit(3))
    expect(steerLimit(-5)).toBe(steerLimit(5))
  })

  it('never exceeds the lateral acceleration limit', () => {
    for (let v = 0.5; v < 10; v += 0.5) {
      const angle = steerLimit(v) * TRUCK.maxSteerAngle
      expect((v * v * Math.tan(angle)) / TRUCK.wheelbase).toBeLessThanOrEqual(TRUCK.maxLateralAcceleration + 1e-9)
    }
  })
})

describe('buildCarConfig', () => {
  it('encodes the requested top speed, and twice the torque to offset ecctrl wheel inertia', () => {
    const { engineMaxRPM = 0, engineHorsepower = 0 } = buildCarConfig(14, 2)
    const topSpeed = ((engineMaxRPM * 2 * Math.PI) / 60) * TRUCK.frontWheel.radius
    const torque = (engineHorsepower * 7022) / engineMaxRPM
    expect(msToKmh(topSpeed)).toBeCloseTo(14)
    expect(torque / TRUCK.frontWheel.radius / TRUCK.mass).toBeCloseTo(2 * 2)
  })

  it('converts km/h and m/s', () => {
    expect(kmhToMs(36)).toBeCloseTo(10)
    expect(msToKmh(10)).toBeCloseTo(36)
  })
})

describe('rear steering', () => {
  it('turns the wheels gradually and back to centre', () => {
    const once = stepSteering(0, keys({ left: true }), 0, 0.1)
    expect(once).toBeCloseTo(TRUCK.steerRate * 0.1)
    expect(stepSteering(0.05, keys(), 0, 0.1)).toBe(0)
    expect(stepSteering(0, keys({ left: true }), 0, 0.1, true)).toBeLessThan(once / 2)
  })

  it('points both rear wheels at the same turning centre', () => {
    const steer = TRUCK.maxSteerAngle
    const radius = TRUCK.wheelbase / Math.tan(steer)
    for (const x of [TRUCK.rearWheel.halfTrack, -TRUCK.rearWheel.halfTrack]) {
      expect(Math.tan(-rearWheelAngle(steer, x)) * (radius - x)).toBeCloseTo(TRUCK.wheelbase)
    }
  })

  it('is symmetrical', () => {
    expect(rearWheelAngle(0.5, 0.4)).toBeCloseTo(-rearWheelAngle(-0.5, -0.4))
    expect(rearWheelAngle(0, 0.4)).toBe(0)
  })
})
