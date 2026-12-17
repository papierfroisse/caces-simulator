import { seededRandom } from '../engine/random'
import { DOCKS, SCHOOL } from './layout'
import { isTunnelOpening, RACK, RACKS, slotPose } from './rackSpec'

type V3 = readonly [number, number, number]

/** Euro pallet 1200 x 800 x 144 mm. Origin: centre of the underside, long side along Z. */
export const PALLET = {
  width: 0.8,
  length: 1.2,
  height: 0.144,
  boardThickness: 0.022,
  blockHeight: 0.078,
  /** Underside of the deck, i.e. where the forks make contact: bottom board + block. */
  entryTop: 0.1,
  mass: 25,
} as const

/** Cartons are stacked 2 x 3 per layer and held together by stretch film. */
export const CARTON = { size: 0.4, height: 0.25, columns: 2, rows: 3 } as const

export interface PalletConfig {
  id: string
  position: V3
  rotationY: number
  /** No layers: an empty pallet */
  goods: { mass: number; layers: number }
}

export const goodsHeight = (p: PalletConfig) => p.goods.layers * CARTON.height
export const cartonsPerLayer = CARTON.columns * CARTON.rows
export const cartonMass = (p: PalletConfig) => p.goods.mass / (p.goods.layers * cartonsPerLayer)
export const palletTotalMass = (p: PalletConfig) => PALLET.mass + p.goods.mass

/** Centre of every carton in the pallet's frame. */
export const cartonPositions = (layers: number): V3[] =>
  Array.from({ length: layers * cartonsPerLayer }, (_, i) => [
    ((i % CARTON.columns) - (CARTON.columns - 1) / 2) * CARTON.size,
    PALLET.height + (Math.floor(i / cartonsPerLayer) + 0.5) * CARTON.height,
    ((Math.floor(i / CARTON.columns) % CARTON.rows) - (CARTON.rows - 1) / 2) * CARTON.size,
  ])

export interface WoodPiece {
  kind: 'bottom' | 'block' | 'stringer' | 'deck'
  at: V3
  size: V3
}

const { width, length, height, boardThickness: board, blockHeight, entryTop } = PALLET
const BLOCK_WIDTHS = [0.1, 0.145, 0.1]
const BLOCK_X = [-(width - 0.1) / 2, 0, (width - 0.1) / 2]
const BLOCK_Z = [-(length - 0.145) / 2, 0, (length - 0.145) / 2]
const DECK_BOARDS = [
  [-0.3275, 0.145],
  [-0.19, 0.1],
  [0, 0.145],
  [0.19, 0.1],
  [0.3275, 0.145],
] as const

/** The 20 timbers of a Euro pallet: 3 bottom boards, 9 blocks, 3 stringers, 5 deck boards. */
export const WOOD_PIECES: readonly WoodPiece[] = [
  ...BLOCK_X.map((x, i): WoodPiece => ({ kind: 'bottom', at: [x, board / 2, 0], size: [BLOCK_WIDTHS[i], board, length] })),
  ...BLOCK_X.flatMap((x, i) =>
    BLOCK_Z.map((z): WoodPiece => ({
      kind: 'block',
      at: [x, board + blockHeight / 2, z],
      size: [BLOCK_WIDTHS[i], blockHeight, 0.145],
    })),
  ),
  ...BLOCK_Z.map((z): WoodPiece => ({ kind: 'stringer', at: [0, entryTop + board / 2, z], size: [width, board, 0.145] })),
  ...DECK_BOARDS.map(([x, w]): WoodPiece => ({ kind: 'deck', at: [x, height - board / 2, 0], size: [w, board, length] })),
]

/** kg/m³, so that the 20 timbers add up to the pallet's mass. */
export const WOOD_DENSITY = PALLET.mass / WOOD_PIECES.reduce((sum, { size: [x, y, z] }) => sum + x * y * z, 0)

/** Filled slots of the training rack: [bay, level, place, layers, goods mass]. The rest is free. */
const TRAINING: readonly [number, number, number, number, number][] = [
  [0, 0, 0, 4, 600], [0, 0, 1, 3, 450], [0, 1, 0, 4, 500], [0, 1, 2, 3, 300], [0, 2, 1, 3, 250],
  [1, 0, 0, 4, 700], [1, 0, 2, 4, 700], [1, 1, 0, 3, 350], [1, 1, 2, 4, 500], [1, 2, 0, 3, 300], [1, 2, 2, 3, 300],
  [2, 0, 1, 4, 600], [2, 1, 1, 4, 400], [2, 2, 0, 3, 250], [2, 2, 2, 4, 400],
]

/** Share of the places taken, by level: picking is kept full, the reserve has room. */
const FILLING = [0.94, 0.94, 0.8, 0.75, 0.7]

/** Stock of the 20 aisles. Seeded: the same warehouse at each start. */
function stock(): PalletConfig[] {
  const random = seededRandom(2026)
  return RACKS.slice(1).flatMap((rack) =>
    Array.from({ length: rack.bays * RACK.levels.length * RACK.placesPerBay }, (_, i): PalletConfig | null => {
      const place = i % RACK.placesPerBay
      const level = Math.floor(i / RACK.placesPerBay) % RACK.levels.length
      const bay = Math.floor(i / (RACK.placesPerBay * RACK.levels.length))
      if (isTunnelOpening(rack, bay, level)) return null
      const [taken, tall, weight] = [random(), random(), random()]
      if (taken > FILLING[level]) return null
      const layers = tall < 0.35 ? 3 : 4
      const mass = Math.round((60 + weight * 130) * layers / 10) * 10
      return { id: `${rack.id}-${bay + 1}-${level}-${place + 1}`, ...slotPose(rack, bay, level, place), goods: { mass, layers } }
    }).filter((p) => p !== null),
  )
}

const onFloor = (id: string, x: number, z: number, layers: number, mass: number, y = 0): PalletConfig => ({
  id,
  position: [x, y, z],
  rotationY: 0,
  goods: { mass, layers },
})

/** Waiting in front of the trailers, and already loaded at the far end of some. */
const docks = () =>
  DOCKS.filter((d) => d.trailer).flatMap(({ x }, i) => [
    onFloor(`Q${i}-1`, x - 3, -35, 4, 480),
    onFloor(`Q${i}-2`, x - 4.4, -35, 3, 300),
    ...(i % 2 ? [onFloor(`T${i}-1`, x - 0.5, -53.8, 4, 400), onFloor(`T${i}-2`, x + 0.5, -53.8, 4, 400)] : []),
  ])

/** Stacks of empty pallets for the order pickers. */
const empties = () =>
  [54, 56, 58, 60].flatMap((x, i) => Array.from({ length: 8 }, (_, n) => onFloor(`V${i}-${n}`, x, 38, 0, 0, n * PALLET.height)))

export const TRAINING_PALLETS: readonly PalletConfig[] = [
  { id: 'A', position: [SCHOOL.x, 0, -2], rotationY: 0, goods: { mass: 800, layers: 4 } },
  { id: 'B', position: [SCHOOL.x + 5, 0, 2], rotationY: Math.PI / 2, goods: { mass: 400, layers: 3 } },
]

export const PALLETS: readonly PalletConfig[] = [
  ...TRAINING_PALLETS,
  ...TRAINING.map(([bay, level, place, layers, mass]) => ({
    id: `E-${bay}-${level}-${place}`,
    ...slotPose(RACKS[0], bay, level, place),
    goods: { mass, layers },
  })),
  ...docks(),
  ...empties(),
  ...stock(),
]

export const DROP_ZONE = { position: [SCHOOL.x, 0, 4], width: 1.4, length: 1.8 } as const
