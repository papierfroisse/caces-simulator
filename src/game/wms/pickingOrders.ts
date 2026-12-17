import { ZONES } from '../world/layout'
import { PALLETS, type PalletConfig } from '../world/palletSpec'
import { productForPallet, type Product } from './catalog'
import { formatRackAddress, parseRackPalletId } from './missions'

export type PickingStage = 'picking' | 'control' | 'wrapping' | 'labeling' | 'expedition'

export interface PickingLine {
  id: string
  palletId: string
  product: Product
  addressLabel: string
  /** World coordinates of the picking pallet (level 0 or 1). */
  position: readonly [number, number, number]
  /** Aisle number (1..20) used to sort an optimal picking path. */
  aisle: number
  quantity: number
  picked: number
}

export interface PickingOrder {
  id: string
  /** 18-digit GS1 Serial Shipping Container Code */
  sscc: string
  lines: readonly PickingLine[]
  /** Index of the current line being picked, or lines.length once picking is done. */
  activeIndex: number
  stage: PickingStage
  wrapped: boolean
  labeled: boolean
  /** Cut-off duration in seconds for OTIF scoring */
  cutoffSeconds: number
  /** Timestamp (ms) when the order started */
  startedAtMs: number
}

let orderSeq = 1

function makeSscc(seq: number): string {
  return `3376012000${String(seq).padStart(7, '0')}${(seq * 7) % 10}`
}

/** World coordinates and tolerance for each northern 3PL process stage. */
export function processStageTarget(stage: Exclude<PickingStage, 'picking'>): {
  label: string
  position: readonly [number, number, number]
  tolerance: readonly [number, number]
} {
  const map: Record<Exclude<PickingStage, 'picking'>, string> = {
    control: 'CONTRÔLE',
    wrapping: 'EMBALLAGE',
    labeling: 'ÉTIQUETAGE',
    expedition: 'EXPÉDITION',
  }
  const title = map[stage]
  const zone = ZONES.find((z) => z.title === title)!
  return {
    label: title,
    position: [zone.x, 0, zone.z],
    tolerance: [zone.width / 2, zone.length / 2],
  }
}

/** Current 3D target coordinates for any stage of a picking order. */
export function currentOrderTarget(order: PickingOrder): {
  label: string
  position: readonly [number, number, number]
  isZone: boolean
  palletId: string | null
} {
  const line = activePickingLine(order)
  if (line) {
    return { label: line.addressLabel, position: line.position, isZone: false, palletId: line.palletId }
  }
  const stage = order.stage === 'picking' ? 'control' : order.stage
  const target = processStageTarget(stage)
  return { label: `ZONE ${target.label}`, position: target.position, isZone: true, palletId: null }
}

/**
 * Generates a 3-line picking order from ground-level (level 0) warehouse pallets,
 * sorted along neighbouring aisles to minimize backtracking, with SSCC and cut-off.
 */
export function generatePickingOrder(
  options: {
    pallets?: readonly PalletConfig[]
    near?: readonly [number, number]
    lineCount?: number
    random?: () => number
    nowMs?: number
  } = {},
): PickingOrder | null {
  const { pallets = PALLETS, near = [7, -31], lineCount = 3, random = Math.random, nowMs = Date.now() } = options
  const groundPallets = pallets.filter((p) => {
    if (p.goods.layers <= 0) return false
    const parsed = parseRackPalletId(p.id)
    return parsed !== null && parsed.level === 0
  })
  if (groundPallets.length < lineCount) return null

  const sorted = [...groundPallets].sort(
    (a, b) => Math.hypot(a.position[0] - near[0], a.position[2] - near[1]) - Math.hypot(b.position[0] - near[0], b.position[2] - near[1]),
  )
  const pool = sorted.slice(0, Math.min(48, sorted.length))
  const chosen: PalletConfig[] = []
  const used = new Set<string>()
  while (chosen.length < lineCount && pool.length > 0) {
    const idx = Math.floor(random() * pool.length)
    const candidate = pool.splice(idx, 1)[0]
    if (used.has(candidate.id)) continue
    used.add(candidate.id)
    chosen.push(candidate)
  }

  const lines: PickingLine[] = chosen
    .map((pallet, idx) => {
      const parsed = parseRackPalletId(pallet.id)!
      const aisle = Number(parsed.rackId.slice(0, -1))
      return {
        id: `L${idx + 1}`,
        palletId: pallet.id,
        product: productForPallet(pallet.id),
        addressLabel: formatRackAddress(parsed.rackId, parsed.bay, parsed.level, parsed.place),
        position: pallet.position,
        aisle,
        quantity: 1 + Math.floor(random() * 2),
        picked: 0,
      }
    })
    .sort((a, b) => a.aisle - b.aisle || a.position[2] - b.position[2])

  const seq = orderSeq++
  const totalQty = lines.reduce((sum, l) => sum + l.quantity, 0)
  return {
    id: `PC-${String(seq).padStart(4, '0')}`,
    sscc: makeSscc(seq),
    lines,
    activeIndex: 0,
    stage: 'picking',
    wrapped: false,
    labeled: false,
    // Generous yet motivating cut-off: 4 min + 35 s per carton
    cutoffSeconds: 240 + totalQty * 35,
    startedAtMs: nowMs,
  }
}

/** Active line of a picking order, or null once all lines are picked. */
export function activePickingLine(order: PickingOrder): PickingLine | null {
  return order.stage === 'picking' ? (order.lines[order.activeIndex] ?? null) : null
}

/** Total cartons already placed on the order picker's pallet. */
export function totalPickedCartons(order: PickingOrder): number {
  return order.lines.reduce((sum, l) => sum + l.picked, 0)
}

/** Records one carton placed onto the order picker's pallet for the active line. */
export function advancePickingOrder(order: PickingOrder): { order: PickingOrder; lineDone: boolean; pickingDone: boolean } {
  const line = activePickingLine(order)
  if (!line) return { order, lineDone: false, pickingDone: true }

  const nextPicked = Math.min(line.quantity, line.picked + 1)
  const lineDone = nextPicked >= line.quantity
  const lines = order.lines.map((l, i) => (i === order.activeIndex ? { ...l, picked: nextPicked } : l))
  const nextIndex = lineDone ? order.activeIndex + 1 : order.activeIndex
  const pickingDone = nextIndex >= lines.length

  return {
    order: {
      ...order,
      lines,
      activeIndex: nextIndex,
      stage: pickingDone ? 'control' : 'picking',
    },
    lineDone,
    pickingDone,
  }
}

/** True when (x, z) is inside the active northern process zone (control, wrapping, labeling, or expedition). */
export function isInActiveProcessZone(order: PickingOrder, x: number, z: number): boolean {
  if (order.stage === 'picking') return false
  const { position, tolerance } = processStageTarget(order.stage)
  return Math.abs(x - position[0]) <= tolerance[0] && Math.abs(z - position[2]) <= tolerance[1]
}

/** Advances through the northern 3PL process chain: control -> wrapping -> labeling -> expedition -> completed. */
export function advanceProcessStage(order: PickingOrder): { order: PickingOrder; completed: boolean } {
  if (order.stage === 'control') {
    return { order: { ...order, stage: 'wrapping' }, completed: false }
  }
  if (order.stage === 'wrapping') {
    return { order: { ...order, stage: 'labeling', wrapped: true }, completed: false }
  }
  if (order.stage === 'labeling') {
    return { order: { ...order, stage: 'expedition', labeled: true }, completed: false }
  }
  if (order.stage === 'expedition') {
    return { order, completed: true }
  }
  return { order, completed: false }
}

/** Remaining seconds until cut-off (negative if overdue). */
export function remainingCutoffSeconds(order: PickingOrder, nowMs = Date.now()): number {
  return Math.ceil(order.cutoffSeconds - (nowMs - order.startedAtMs) / 1000)
}
