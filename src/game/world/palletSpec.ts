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

export interface PalletConfig {
  id: string
  position: [number, number, number]
  rotationY: number
  goods: { mass: number; height: number }
}

/** Phase 1 exercise: move the first pallet into the drop zone. */
export const PALLETS: readonly PalletConfig[] = [
  { id: 'A', position: [0, 0, -2], rotationY: 0, goods: { mass: 800, height: 1 } },
  { id: 'B', position: [5, 0, 2], rotationY: Math.PI / 2, goods: { mass: 400, height: 0.75 } },
]

export const DROP_ZONE = { position: [0, 0, 4], width: 1.4, length: 1.8 } as const

export const palletTotalMass = (p: PalletConfig) => PALLET.mass + p.goods.mass
