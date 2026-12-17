import type { CarConfigType, VehicleInput } from 'ecctrl/vehicle'
import type { DriveInput } from '../input/keyboard'
import { TRUCK } from './truckSpec'

const GRAVITY = 9.81
/** ecctrl converts horsepower to torque with: torque = hp * 7022 / rpm */
const ECCTRL_HP_TO_TORQUE = 7022
/**
 * ecctrl gives each wheel a rotational inertia equal to the mass it carries, so speeding up
 * or braking has to move the truck's mass twice. Torques are doubled to compensate.
 */
const ECCTRL_MASS_FACTOR = 2
/** m/s under which the truck counts as stopped */
export const STOP_SPEED = 0.3

export const kmhToMs = (kmh: number) => kmh / 3.6
export const msToKmh = (ms: number) => ms * 3.6

/** Translates "max speed + acceleration" into ecctrl's engine settings (direct drive, ratio 1). */
export function buildCarConfig(maxSpeedKmh: number, acceleration: number): Partial<CarConfigType> {
  const wheelRpm = ((kmhToMs(maxSpeedKmh) / TRUCK.wheel.radius) * 60) / (2 * Math.PI)
  const torque = ECCTRL_MASS_FACTOR * TRUCK.mass * acceleration * TRUCK.wheel.radius
  return {
    engineMaxRPM: wheelRpm,
    engineHorsepower: (torque * wheelRpm) / ECCTRL_HP_TO_TORQUE,
    gearRatios: [1],
    finalDriveRatio: 1,
    reverseRPMScale: 1,
    steerRate: TRUCK.steerRate,
    maxSteerAngle: TRUCK.maxSteerAngle,
    // Full torque up to 85% of max speed, then fades to zero at max speed.
    engineTorqueCurveData: {
      points: [
        { x: 0, y: 1, r_out: 0 },
        { x: 0.85, y: 1, r_in: 0, r_out: 0 },
        { x: 1, y: 0, r_in: 0 },
      ],
      samples: 100,
    },
    // Speed-dependent steering is handled by steerDemand(), which also covers reverse.
    steerAngleCurveData: {
      points: [
        { x: 0, y: 1, r_out: 0 },
        { x: 1, y: 1, r_in: 0 },
      ],
      samples: 2,
    },
  }
}

/** Share of the steering lock allowed at this speed (0..1), from a = v² · tan(angle) / wheelbase. */
export function steerLimit(speed: number): number {
  const grip = (TRUCK.maxLateralAcceleration * TRUCK.wheelbase) / Math.max(speed * speed, 1e-6)
  return Math.min(1, Math.atan(grip) / TRUCK.maxSteerAngle)
}

/**
 * Keys + signed speed (m/s, positive forward) -> vehicle command.
 * Asking for the opposite direction brakes first, then drives off once stopped.
 */
export function resolveDriveCommand(input: DriveInput, speed: number): VehicleInput {
  const throttle = Number(input.forward) - Number(input.backward)
  const steer = Number(input.right) - Number(input.left)
  const opposing = throttle * speed < 0 && Math.abs(speed) > STOP_SPEED
  const holding = throttle === 0 && Math.abs(speed) < STOP_SPEED
  const brake = input.brake || opposing || holding
  return {
    forward: !brake && throttle > 0,
    backward: !brake && throttle < 0,
    brake,
    joystickL: { x: steer * steerLimit(speed), y: 0 },
  }
}

/** Per-wheel settings derived from the truck's mass and geometry. */
export function buildWheelTuning() {
  const massPerWheel = TRUCK.mass / 4
  const { restCompression, dampingRatio, travel } = TRUCK.suspension
  const springK = (massPerWheel * GRAVITY) / restCompression
  return {
    springK,
    dampingC: 2 * dampingRatio * Math.sqrt(springK * massPerWheel),
    maxBrakeTorque: ECCTRL_MASS_FACTOR * massPerWheel * TRUCK.brakeDeceleration * TRUCK.wheel.radius,
    /** Height of the suspension mount so that the body origin rests on the ground. */
    mountY: TRUCK.wheel.radius + travel - restCompression,
  }
}
