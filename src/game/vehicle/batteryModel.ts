import { BATTERY, TRUCK } from './truckSpec'

const GRAVITY = 9.81
/** Estimates: lights, electronics, pumps at rest. */
const IDLE_WATTS = 500
const ROLLING_RESISTANCE = 0.02
const DRIVE_EFFICIENCY = 0.8
const HYDRAULIC_EFFICIENCY = 0.6
const REGEN_EFFICIENCY = 0.4
const CARRIAGE_MASS = 300

export interface PowerUse {
  /** m/s, signed */
  speed: number
  /** m/s², along the direction the truck faces */
  acceleration: number
  /** m/s, positive up */
  liftVelocity: number
  loadKg: number
}

export function powerWatts({ speed, acceleration, liftVelocity, loadKg }: PowerUse): number {
  const mass = TRUCK.mass + loadKg
  const rolling = mass * GRAVITY * ROLLING_RESISTANCE * Math.abs(speed)
  const traction = rolling + mass * acceleration * speed
  const drive = traction > 0 ? traction / DRIVE_EFFICIENCY : traction * REGEN_EFFICIENCY
  const lift = ((loadKg + CARRIAGE_MASS) * GRAVITY * Math.max(0, liftVelocity)) / HYDRAULIC_EFFICIENCY
  return IDLE_WATTS + drive + lift
}

/** Charge is 0..1 of the nominal capacity. */
export function drainBattery(charge: number, use: PowerUse, dt: number): number {
  const kwh = (powerWatts(use) * dt) / 3_600_000
  return Math.min(1, Math.max(0, charge - kwh / BATTERY.capacityKwh))
}

/** Below the minimum charge the truck refuses to lift, so the driver goes to recharge. */
export const canLift = (charge: number) => charge > BATTERY.minCharge
