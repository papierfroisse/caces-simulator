import { WOOD_PIECES, type WoodPiece } from './palletSpec'

type V3 = readonly [number, number, number]
interface Vec {
  x: number
  y: number
  z: number
}

/**
 * Sudden change of speed, m/s, that each material withstands. Estimates, tuned on free falls:
 * 2.6 m/s is a drop of 35 cm, 3.4 m/s of 60 cm, 7.7 m/s a fall from the second rack level.
 */
export const BREAKING_SPEED = { film: 2.6, wood: 3.4, carton: 2.8 } as const
/**
 * Loads withstand this many times more with the training margin. A pallet then survives a drop
 * from 75 cm, a fall from the second rack level still destroys it.
 */
export const TRAINING_MARGIN = 1.5
/** Above its breaking speed by this much, everything that can come off does. */
const TOTAL_LOSS = 5

const GRAVITY = 9.81

export interface Motion {
  linear: Vec
  angular: Vec
}

/** Velocity of a point at `r` from the centre of mass. */
const pointVelocity = ({ linear: v, angular: w }: Motion, [x, y, z]: V3): V3 => [
  v.x + w.y * z - w.z * y,
  v.y + w.z * x - w.x * z,
  v.z + w.x * y - w.y * x,
]

/**
 * Hardest knock felt by a body during one step: the largest change of speed among the given
 * points (world axes, from the centre of mass), free fall excluded.
 */
export function impact(before: Motion, after: Motion, points: readonly V3[], dt: number) {
  let speed = 0
  let index = 0
  points.forEach((point, i) => {
    const a = pointVelocity(before, point)
    const b = pointVelocity(after, point)
    const change = Math.hypot(b[0] - a[0], b[1] - a[1] + GRAVITY * dt, b[2] - a[2])
    if (change > speed) {
      speed = change
      index = i
    }
  })
  return { speed, index }
}

export interface BrokenPallet {
  /** Timbers still nailed together */
  frame: WoodPiece[]
  loose: WoodPiece[]
}

/** Nailed boards come off first, blocks last. */
const FRAGILITY = { deck: 1, bottom: 0.9, stringer: 0.6, block: 0.35 } as const

/** Cuts a board across its length, at an uneven place. */
function snap(piece: WoodPiece, ratio: number): WoodPiece[] {
  const axis = piece.size[2] >= piece.size[0] ? 2 : 0
  const full = piece.size[axis]
  return [ratio, 1 - ratio].map((share, i) => {
    const size = [...piece.size] as [number, number, number]
    const at = [...piece.at] as [number, number, number]
    size[axis] = full * share - 0.004
    at[axis] += (i === 0 ? -1 : 1) * (full * (1 - share)) / 2
    return { ...piece, at, size }
  })
}

/** Splits a pallet hit at `at` (pallet frame). Timbers near the impact give way first. */
export function breakPallet(speed: number, at: V3, random: () => number): BrokenPallet {
  const severity = Math.min(1, Math.max(0, (speed - BREAKING_SPEED.wood) / TOTAL_LOSS))
  const result: BrokenPallet = { frame: [], loose: [] }
  for (const piece of WOOD_PIECES) {
    const reach = piece.size.map((s, i) => Math.max(0, Math.abs(at[i] - piece.at[i]) - s / 2))
    const distance = Math.hypot(...reach)
    const closeness = Math.exp(-distance / (0.25 + severity * 0.8))
    const risk = FRAGILITY[piece.kind] * closeness * (0.75 + severity)
    if (random() >= risk) {
      result.frame.push(piece)
      continue
    }
    const snaps = piece.kind !== 'block' && random() < 0.35 + severity * 0.5
    result.loose.push(...(snaps ? snap(piece, 0.3 + random() * 0.4) : [piece]))
  }
  // Two or three timbers do not make a pallet any more.
  if (result.frame.length < 4) {
    result.loose.push(...result.frame)
    result.frame = []
  }
  return result
}
