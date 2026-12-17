import { PALLET } from '../world/palletSpec'
import { FORKS } from './truckSpec'

/** Pallet origin seen from the forks: origin at the heel, on the blade's upper face. */
export interface PalletInForkFrame {
  x: number
  y: number
  z: number
  yaw: number
}

/**
 * away: forks are not in this pallet
 * partial: forks are in, but not far enough to lift safely
 * ready: can be lifted
 */
export type Engagement = 'away' | 'partial' | 'ready'

/** Largest gap allowed between the pallet and the fork heel. */
export const MAX_HEEL_GAP = 0.2
const MAX_LATERAL_OFFSET = 0.063
const MAX_YAW_ERROR = (6 * Math.PI) / 180

/** A Euro pallet can be entered from its four sides: measure against the closest one. */
export function assessEngagement(p: PalletInForkFrame): Engagement {
  const quarterTurns = Math.round(p.yaw / (Math.PI / 2))
  const yawError = Math.abs(p.yaw - quarterTurns * (Math.PI / 2))
  const depth = quarterTurns % 2 === 0 ? PALLET.length : PALLET.width
  const heelGap = p.z - depth / 2

  const insideOpening = deckGap(p) > -0.02 && deckGap(p) < PALLET.blockHeight
  const aligned = yawError <= MAX_YAW_ERROR && Math.abs(p.x) <= MAX_LATERAL_OFFSET
  if (!insideOpening || !aligned || heelGap >= FORKS.length || heelGap < -0.1) return 'away'
  return heelGap <= MAX_HEEL_GAP ? 'ready' : 'partial'
}

/** Vertical distance from the blades up to the underside of the pallet deck. */
export const deckGap = (p: Pick<PalletInForkFrame, 'y'>) => p.y + PALLET.entryTop
