/**
 * Floor plan of the warehouse, after docs/reference/plan-entrepot.png. Metres, origin in the middle.
 * North (+Z) is the top of the plan, so aisle 1, on its left, is on the +X side.
 *
 *   process zones        z 28 to 40
 *   20 aisles of racks   z -20 to 22, with a training strip beyond aisle 20
 *   loading docks        z -41, trailers behind the wall
 */
export const HALL = { width: 152, length: 82 } as const
export const HALL_HEIGHT = 10

export const AISLES = { count: 20, pitch: 6.6, bays: 15, centreX: 7, centreZ: 1 } as const
/** From the middle of an aisle to the middle of its racks: leaves 4.1 m between two facing pallets. */
export const RACK_OFFSET = 2.65
/** `i` from 0 */
export const aisleX = (i: number) => AISLES.centreX + ((AISLES.count - 1) / 2 - i) * AISLES.pitch

/** Training strip: the exercise of the CACES, apart from the traffic. */
export const SCHOOL = { x: -67.5 } as const

export type StartPlace = 'warehouse' | 'school'
export const START: Record<StartPlace, [number, number, number]> = {
  warehouse: [aisleX(9), 0, -31],
  school: [SCHOOL.x, 0, -8],
}

export interface Zone {
  title: string
  subtitle: string
  color: string
  /** Centre and size */
  x: number
  z: number
  width: number
  length: number
}

/** Order flow, from the left of the plan to the right. */
export const ZONES: readonly Zone[] = [
  { title: 'DÉPART PRÉPA', subtitle: 'Palettes vides et cartons', color: '#2e7d32', x: 60, width: 22 },
  { title: 'CONTRÔLE', subtitle: 'Référence, quantité, état', color: '#5b6672', x: 35, width: 22 },
  { title: 'EMBALLAGE', subtitle: 'Filmage des palettes', color: '#1565c0', x: 9, width: 24 },
  { title: 'ÉTIQUETAGE', subtitle: 'Étiquettes d’expédition', color: '#c77800', x: -16, width: 20 },
  { title: 'EXPÉDITION', subtitle: 'Préparation des envois', color: '#2e7d32', x: -43, width: 28 },
].map((zone) => ({ ...zone, z: 34, length: 12 }))

/** Worktops of the process zones: [x, z, width, depth] */
export const TABLES: readonly (readonly [number, number, number, number])[] = [
  ...[28, 35, 42].map((x) => [x, 38.6, 3, 0.8] as const),
  ...[2, 16].map((x) => [x, 38.6, 3, 0.8] as const),
  ...[-20, -12].map((x) => [x, 38.6, 3, 0.8] as const),
]

/** A semi-trailer backed against the wall, its floor level with the hall. Inside dimensions. */
export const TRAILER = { width: 2.48, height: 2.7, length: 13.6 } as const
export const DOCKS: readonly { x: number; trailer: boolean }[] = Array.from({ length: 10 }, (_, i) => ({
  x: AISLES.centreX + (4.5 - i) * 13,
  trailer: [0, 1, 3, 4, 6, 8].includes(i),
}))
