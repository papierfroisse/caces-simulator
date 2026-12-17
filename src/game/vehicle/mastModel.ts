import { FORKS, MAST, TRUCK } from './truckSpec'

export interface MastState {
  /** Carriage height above its lowest position, m */
  lift: number
  /** m/s, positive up */
  liftVelocity: number
  /** rad, positive = tilted back (fork tips up) */
  tilt: number
}

export interface MastCommand {
  /** -1 lower, 0 hold, 1 raise */
  lift: number
  /** -1 forward, 0 hold, 1 back */
  tilt: number
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Clearance kept between the fork tips and the floor. */
const TIP_CLEARANCE = 0.01

/** Forward tilt the forks can take at this height before their tips touch the floor. */
export function maxForwardTilt(lift: number): number {
  const underside = FORKS.loweredTop - FORKS.thickness + lift
  const reach = FORKS.faceZ + FORKS.length - MAST.pivot.z
  return Math.min(MAST.tiltForward, Math.max(0, (underside - TIP_CLEARANCE) / reach))
}

export function stepMast(state: MastState, command: MastCommand, loadKg: number, dt: number): MastState {
  const laden = clamp(loadKg / TRUCK.ratedCapacity, 0, 1)
  const speed =
    command.lift > 0
      ? lerp(MAST.liftSpeed.unladen, MAST.liftSpeed.laden, laden)
      : lerp(MAST.lowerSpeed.unladen, MAST.lowerSpeed.laden, laden)

  const maxChange = MAST.liftAcceleration * dt
  let liftVelocity = state.liftVelocity + clamp(command.lift * speed - state.liftVelocity, -maxChange, maxChange)
  const target = state.lift + liftVelocity * dt
  const lift = clamp(target, 0, MAST.maxLift)
  if (lift !== target) liftVelocity = 0

  const tilt = clamp(state.tilt + command.tilt * MAST.tiltSpeed * dt, -maxForwardTilt(lift), MAST.tiltBack)
  return { lift, liftVelocity, tilt }
}

/**
 * Automatic levelling, as on recent trucks: tilting stops when the forks come level.
 * Release the control and press again to go further.
 */
export function stopAtLevel(from: MastState, to: MastState): { mast: MastState; stopped: boolean } {
  const crossing = from.tilt !== 0 && from.tilt * to.tilt <= 0
  return crossing ? { mast: { ...to, tilt: 0 }, stopped: true } : { mast: to, stopped: false }
}

/** Rise of the inner mast stage: nothing during free lift, then up to the extended height. */
export function innerStageRise(lift: number): number {
  const ratio = (MAST.extendedHeight - MAST.loweredHeight) / (MAST.maxLift - MAST.freeLift)
  return Math.max(0, lift - MAST.freeLift) * ratio
}

/** Height of the fork heel above the floor: what the driver reads as "fork height". */
export const forkHeight = (lift: number) => FORKS.loweredTop - FORKS.thickness + lift
