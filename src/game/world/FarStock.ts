import { BoxGeometry, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import { box, merge } from '../engine/geometry'
import type { StoredPallet } from './LoadSystem'
import { CARTON, PALLET } from './palletSpec'

/** Same silhouette as the real pallet, with a tenth of its faces. */
const palletGeometry = merge([
  box([PALLET.width, 0.044, PALLET.length], [0, PALLET.height - 0.022, 0]),
  ...[-0.35, 0, 0.35].map((x) => box([0.12, 0.1, PALLET.length], [x, 0.05, 0])),
])

/** A block of cartons as one box, the carton's picture repeated on its faces. */
function goodsGeometry(layers: number): BufferGeometry {
  const size = [CARTON.size * CARTON.columns - 0.012, CARTON.height * layers, CARTON.size * CARTON.rows - 0.012] as const
  const geometry = new BoxGeometry(...size)
  geometry.translate(0, PALLET.height + size[1] / 2, 0)
  const uv = geometry.getAttribute('uv')
  // Faces come in the order +X -X +Y -Y +Z -Z, four corners each.
  const repeats = [[CARTON.rows, layers], [CARTON.columns, CARTON.rows], [CARTON.columns, layers]]
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = repeats[Math.floor(i / 8)]
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
  }
  return geometry
}

/** m, side of the squares drawn together: what is out of sight is skipped as a whole */
const CHUNK = 14
const ONE = new Vector3(1, 1, 1)
const NONE = new Vector3(0, 0, 0)
const matrix = new Matrix4()
const at = new Vector3()
const turn = new Quaternion()

/** Draws the pallets that are too far away to be real, in a few hundred draw calls at most. */
export class FarStock {
  readonly group = new Group()
  private readonly places: { mesh: InstancedMesh; index: number }[][]

  constructor(stored: readonly StoredPallet[], wood: Material, cardboard: Material) {
    this.places = stored.map(() => [])
    const layers = [...new Set(stored.map(({ config }) => config.goods.layers))].filter((n) => n > 0)
    const geometries = new Map(layers.map((n) => [n, goodsGeometry(n)]))
    const chunks = new Map<string, StoredPallet[]>()
    for (const pallet of stored) {
      const [x, , z] = pallet.position
      const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
      const chunk = chunks.get(key)
      if (chunk) chunk.push(pallet)
      else chunks.set(key, [pallet])
    }
    for (const chunk of chunks.values()) {
      this.add(chunk, palletGeometry, wood)
      for (const [n, geometry] of geometries) this.add(chunk.filter(({ config }) => config.goods.layers === n), geometry, cardboard)
    }
  }

  private add(pallets: StoredPallet[], geometry: BufferGeometry, material: Material) {
    if (pallets.length === 0) return
    const mesh = new InstancedMesh(geometry, material, pallets.length)
    mesh.castShadow = false
    mesh.receiveShadow = true
    pallets.forEach((pallet, index) => {
      this.places[pallet.index].push({ mesh, index })
      this.write(mesh, index, pallet, true)
    })
    mesh.computeBoundingSphere()
    this.group.add(mesh)
  }

  private write(mesh: InstancedMesh, index: number, { position, rotation }: StoredPallet, visible: boolean) {
    matrix.compose(at.set(...position), turn.copy(rotation as Quaternion), visible ? ONE : NONE)
    mesh.setMatrixAt(index, matrix)
    mesh.instanceMatrix.needsUpdate = true
  }

  show(pallet: StoredPallet, visible: boolean) {
    for (const { mesh, index } of this.places[pallet.index]) {
      this.write(mesh, index, pallet, visible)
      // It may have been moved out of the square it belonged to.
      if (visible) mesh.boundingSphere?.expandByPoint(at.setY(at.y + 1.2))
    }
  }

  dispose() {
    for (const child of this.group.children) if (child instanceof InstancedMesh) child.dispose()
  }
}
