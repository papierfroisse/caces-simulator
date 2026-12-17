import { DOCKS, ZONES } from '../world/layout'
import { PALLETS, type PalletConfig } from '../world/palletSpec'
import { isTunnelOpening, RACK, RACKS, slotPose } from '../world/rackSpec'
import { productForPallet, type Product } from './catalog'

export type MissionType = 'receiving' | 'restock' | 'shipping'
export type MissionStatus = 'pickup' | 'carry' | 'done'

export interface WmsMission {
  id: string
  type: MissionType
  title: string
  product: Product
  palletId: string
  fromLabel: string
  fromPos: readonly [number, number, number]
  toLabel: string
  toPos: readonly [number, number, number]
  /** Accepted drop tolerance (m) around toPos */
  tolerance: readonly [number, number, number]
  status: MissionStatus
}

export interface RackSlotRef {
  rackId: string
  bay: number
  level: number
  place: number
  position: readonly [number, number, number]
}

/** Max level reachable by the Cat. 3 counterbalance mast (3.0 m). */
const CAT3_MAX_LEVEL = 2

export function formatRackAddress(rackId: string, bay: number, level: number, place: number): string {
  const side = rackId.endsWith('L') ? 'G' : rackId.endsWith('R') ? 'D' : ''
  const aisle = side ? rackId.slice(0, -1).padStart(2, '0') : rackId
  return `A${aisle}${side} · T${String(bay + 1).padStart(2, '0')} · N${level} · P${place + 1}`
}

/** Parses an aisle stock pallet id like "9L-4-2-1" into its rack coordinates. */
export function parseRackPalletId(id: string): { rackId: string; bay: number; level: number; place: number } | null {
  const match = /^(\d+[LR])-(\d+)-(\d+)-(\d+)$/.exec(id)
  if (!match) return null
  return {
    rackId: match[1],
    bay: Number(match[2]) - 1,
    level: Number(match[3]),
    place: Number(match[4]) - 1,
  }
}

/** Computes all unoccupied slots in the 20 warehouse aisles up to `maxLevel`. */
export function findFreeSlots(pallets: readonly PalletConfig[] = PALLETS, maxLevel = CAT3_MAX_LEVEL): RackSlotRef[] {
  const taken = new Set(pallets.map((p) => p.id))
  const free: RackSlotRef[] = []
  for (const rack of RACKS.slice(1)) {
    for (let bay = 0; bay < rack.bays; bay++) {
      for (let level = 0; level <= Math.min(maxLevel, RACK.levels.length - 1); level++) {
        for (let place = 0; place < RACK.placesPerBay; place++) {
          if (isTunnelOpening(rack, bay, level)) continue
          const id = `${rack.id}-${bay + 1}-${level}-${place + 1}`
          if (taken.has(id)) continue
          free.push({ rackId: rack.id, bay, level, place, position: slotPose(rack, bay, level, place).position })
        }
      }
    }
  }
  return free
}

function pickNearest<T>(items: readonly T[], posOf: (item: T) => readonly [number, number, number], x: number, z: number, random: () => number): T | null {
  if (items.length === 0) return null
  // Pick among the 12 closest candidates so missions feel brisk rather than 140 m across the hall every time.
  const sorted = [...items].sort((a, b) => {
    const [ax, , az] = posOf(a)
    const [bx, , bz] = posOf(b)
    return Math.hypot(ax - x, az - z) - Math.hypot(bx - x, bz - z)
  })
  const pool = sorted.slice(0, Math.min(12, sorted.length))
  return pool[Math.floor(random() * pool.length)]
}

let sequence = 1

/** Generates a realistic warehouse WMS mission (receiving, restock, or shipping) reachable by the Cat. 3 truck. */
export function generateMission(
  options: {
    pallets?: readonly PalletConfig[]
    excludePalletIds?: ReadonlySet<string>
    near?: readonly [number, number]
    preferredType?: MissionType
    maxLevel?: number
    random?: () => number
  } = {},
): WmsMission | null {
  const { pallets = PALLETS, excludePalletIds = new Set(), near = [7, -31], preferredType, maxLevel = CAT3_MAX_LEVEL, random = Math.random } = options
  const available = pallets.filter((p) => p.goods.layers > 0 && !excludePalletIds.has(p.id))
  const freeSlots = findFreeSlots(pallets, maxLevel)

  const types: MissionType[] = preferredType
    ? [preferredType, 'receiving', 'restock', 'shipping']
    : (['receiving', 'restock', 'shipping'] as const).slice().sort(() => random() - 0.5)

  for (const type of types) {
    if (type === 'receiving') {
      const dockPallets = available.filter((p) => p.id.startsWith('Q') || p.id.startsWith('T'))
      const pallet = pickNearest(dockPallets, (p) => p.position, near[0], near[1], random)
      const target = pallet ? pickNearest(freeSlots.filter((s) => s.level <= maxLevel), (s) => s.position, pallet.position[0], pallet.position[2], random) : null
      if (!pallet || !target) continue
      const dockIndex = Number(pallet.id.slice(1).split('-')[0])
      const openDocks = DOCKS.map((d, i) => ({ ...d, num: i + 1 })).filter((d) => d.trailer)
      const dockNum = openDocks[dockIndex]?.num ?? dockIndex + 1
      const inTrailer = pallet.id.startsWith('T')
      return {
        id: `OF-${String(sequence++).padStart(4, '0')}`,
        type,
        title: 'Réception → Mise en stock',
        product: productForPallet(pallet.id),
        palletId: pallet.id,
        fromLabel: inTrailer ? `QUAI ${dockNum} (remorque)` : `QUAI ${dockNum} (tampon)`,
        fromPos: pallet.position,
        toLabel: formatRackAddress(target.rackId, target.bay, target.level, target.place),
        toPos: target.position,
        tolerance: [0.35, 0.12, 0.35],
        status: 'pickup',
      }
    }

    if (type === 'restock') {
      const reservePallets = available.filter((p) => {
        const parsed = parseRackPalletId(p.id)
        return parsed !== null && parsed.level >= 2 && parsed.level <= maxLevel
      })
      const pickingSlots = freeSlots.filter((s) => s.level === 0 || s.level === 1)
      const pallet = pickNearest(reservePallets, (p) => p.position, near[0], near[1], random)
      const target = pallet ? pickNearest(pickingSlots, (s) => s.position, pallet.position[0], pallet.position[2], random) : null
      if (!pallet || !target) continue
      const from = parseRackPalletId(pallet.id)!
      return {
        id: `RA-${String(sequence++).padStart(4, '0')}`,
        type,
        title: 'Réassort Réserve → Picking',
        product: productForPallet(pallet.id),
        palletId: pallet.id,
        fromLabel: formatRackAddress(from.rackId, from.bay, from.level, from.place),
        fromPos: pallet.position,
        toLabel: formatRackAddress(target.rackId, target.bay, target.level, target.place),
        toPos: target.position,
        tolerance: [0.35, 0.12, 0.35],
        status: 'pickup',
      }
    }

    if (type === 'shipping') {
      const stockPallets = available.filter((p) => {
        const parsed = parseRackPalletId(p.id)
        return parsed !== null && parsed.level <= 1
      })
      const shipZone = ZONES.find((z) => z.title === 'EXPÉDITION')
      const pallet = pickNearest(stockPallets, (p) => p.position, near[0], near[1], random)
      if (!pallet || !shipZone) continue
      const from = parseRackPalletId(pallet.id)!
      const offsetX = (random() - 0.5) * (shipZone.width - 6)
      const offsetZ = (random() - 0.5) * (shipZone.length - 4)
      return {
        id: `EX-${String(sequence++).padStart(4, '0')}`,
        type,
        title: 'Sortie stock → Expédition',
        product: productForPallet(pallet.id),
        palletId: pallet.id,
        fromLabel: formatRackAddress(from.rackId, from.bay, from.level, from.place),
        fromPos: pallet.position,
        toLabel: 'ZONE EXPÉDITION',
        toPos: [shipZone.x + offsetX, 0, shipZone.z + offsetZ],
        tolerance: [shipZone.width / 2, 0.15, shipZone.length / 2],
        status: 'pickup',
      }
    }
  }

  return null
}

/** Checks whether a dropped pallet satisfies the active WMS mission. */
export function evaluateMissionDrop(
  mission: WmsMission,
  palletId: string,
  pos: readonly [number, number, number],
  intact: boolean,
): 'completed' | 'damaged' | 'wrong-place' | 'other-pallet' {
  if (palletId !== mission.palletId) return 'other-pallet'
  if (!intact) return 'damaged'
  const [tx, ty, tz] = mission.toPos
  const [tolX, tolY, tolZ] = mission.tolerance
  const inside = Math.abs(pos[0] - tx) <= tolX && Math.abs(pos[1] - ty) <= tolY && Math.abs(pos[2] - tz) <= tolZ
  return inside ? 'completed' : 'wrong-place'
}
