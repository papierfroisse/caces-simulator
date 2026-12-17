import { AISLES, aisleX, RACK_OFFSET, SCHOOL } from './layout'

/**
 * Pallet racking. Each bay takes 3 Euro pallets side by side, on the floor and on four beam levels: picking
 * on the floor and on the first beams, reserve above.
 * Rack frame: origin on the floor at the centre, bays along X, depth along Z. Generic dimensions.
 */
export const RACK = {
  bayWidth: 2.7,
  uprightWidth: 0.1,
  /** Front to rear face. Pallets are 1.2 m deep and overhang by 10 cm on each side. */
  depth: 1,
  beamHeight: 0.11,
  beamDepth: 0.05,
  uprightHeight: 6.9,
  /** Height of the surface that carries the pallets, floor first. */
  levels: [0, 1.5, 3, 4.5, 6],
  placesPerBay: 3,
} as const

export interface RackConfig {
  id: string
  position: readonly [number, number]
  /** Quarter turns around Y. At 0 the front face looks towards -Z. */
  quarterTurns: 0 | 1
  bays: number
}

/** The training rack, facing its starting point, then both sides of each aisle: 1L, 1R, 2L... */
export const RACKS: readonly RackConfig[] = [
  { id: 'E', position: [SCHOOL.x, 12.5], quarterTurns: 0, bays: 3 },
  ...Array.from({ length: AISLES.count * 2 }, (_, i): RackConfig => {
    const aisle = Math.floor(i / 2)
    const side = i % 2 === 0 ? 1 : -1
    return {
      id: `${aisle + 1}${side > 0 ? 'L' : 'R'}`,
      position: [aisleX(aisle) + side * RACK_OFFSET, AISLES.centreZ],
      quarterTurns: 1,
      bays: AISLES.bays,
    }
  }),
]

/** Central cross-aisle tunnel bay index (levels 0 & 1 open so trucks drive straight across all 20 aisles). */
export const TUNNEL_BAY = 7

/** True when a given rack bay/level is part of the open cross-aisle tunnel. */
export const isTunnelOpening = (rack: RackConfig, bay: number, level: number) =>
  rack.id !== 'E' && bay === TUNNEL_BAY && level <= 1
export const BAY_PITCH = RACK.bayWidth + RACK.uprightWidth
const PLACE_PITCH = RACK.bayWidth / RACK.placesPerBay

/** Centre of a bay along the rack. */
export const bayX = (rack: RackConfig, bay: number) => (bay - (rack.bays - 1) / 2) * BAY_PITCH
/** Uprights stand between bays and at both ends. */
export const uprightX = (rack: RackConfig, i: number) => (i - rack.bays / 2) * BAY_PITCH

export const toWorld = (rack: RackConfig, x: number, z: number): [number, number] =>
  rack.quarterTurns === 0 ? [rack.position[0] + x, rack.position[1] + z] : [rack.position[0] + z, rack.position[1] - x]

const toRack = (rack: RackConfig, x: number, z: number): [number, number] => {
  const dx = x - rack.position[0]
  const dz = z - rack.position[1]
  return rack.quarterTurns === 0 ? [dx, dz] : [-dz, dx]
}

export function slotPose(rack: RackConfig, bay: number, level: number, place: number) {
  const x = bayX(rack, bay) + (place - (RACK.placesPerBay - 1) / 2) * PLACE_PITCH
  const [wx, wz] = toWorld(rack, x, 0)
  return {
    position: [wx, RACK.levels[level], wz] as [number, number, number],
    rotationY: (rack.quarterTurns * Math.PI) / 2,
  }
}

/** Level (0 = floor) on which a pallet standing here is stored, or null when it is not in a rack. */
export function storedLevel(x: number, y: number, z: number): { rack: string; level: number } | null {
  for (const rack of RACKS) {
    const [rx, rz] = toRack(rack, x, z)
    if (Math.abs(rx) > (rack.bays * BAY_PITCH) / 2 || Math.abs(rz) > 0.15) continue
    const level = RACK.levels.findIndex((h) => Math.abs(y - h) < 0.06)
    if (level >= 0) return { rack: rack.id, level }
  }
  return null
}

/** How far a pallet may be from the middle of the rack and still rest on both beams. */
const DEPTH_TOLERANCE = 0.1

/** A carried pallet that can be lowered onto a beam level: above it, and deep enough to rest on both beams. */
export function aboveSlot(x: number, y: number, z: number): boolean {
  return RACKS.some((rack) => {
    const [rx, rz] = toRack(rack, x, z)
    if (Math.abs(rx) > (rack.bays * BAY_PITCH) / 2 || Math.abs(rz) > DEPTH_TOLERANCE) return false
    return RACK.levels.slice(1).some((h) => y - h > 0.01 && y - h < 0.45)
  })
}

/** Exercise: store pallet A here, on the second beam level. Straight ahead of the drop zone. */
export const TARGET_SLOT = { rack: RACKS[0], bay: 1, level: 2, place: 1 } as const
