import { useEffect, useRef, type RefObject } from 'react'
import { useRapier } from '@react-three/rapier'
import { BoxGeometry, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, type InstancedMesh } from 'three'
import { box, merge, roundedBox } from '../engine/geometry'
import { cardboardTexture, woodTexture } from '../engine/textures'
import type { TruckRig } from '../vehicle/truckRig'
import { bodyPose, LoadSystem } from './LoadSystem'
import { CARTON, cartonPositions, goodsHeight, PALLET, PALLETS, WOOD_PIECES } from './palletSpec'

const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 })
const cardboard = new MeshStandardMaterial({ map: cardboardTexture(), roughness: 0.92 })
const film = new MeshPhysicalMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.1,
  roughness: 0.12,
  clearcoat: 1,
  depthWrite: false,
})

const palletGeometry = merge(WOOD_PIECES.map(({ size, at }) => box(size, at)))
const cartonGeometry = roundedBox([CARTON.size - 0.012, CARTON.height - 0.006, CARTON.size - 0.012], 0.008, [0, 0, 0])
const unitBox = new BoxGeometry(1, 1, 1)

/** Cartons of every pallet, and the instance number of the first one. */
const CARTONS = PALLETS.map(({ goods }) => cartonPositions(goods.layers))
const FIRST_CARTON = CARTONS.map((_, i) => CARTONS.slice(0, i).reduce((n, c) => n + c.length, 0))
const CARTON_COUNT = CARTONS.reduce((n, c) => n + c.length, 0)

const pose = new Matrix4()
const local = new Matrix4()
const scale = new Vector3()

/** Draws every pallet with three instanced meshes. Only a pallet that moves is written again. */
export function Loads({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const pallets = useRef<InstancedMesh>(null)
  const films = useRef<InstancedMesh>(null)
  const cartons = useRef<InstancedMesh>(null)

  useEffect(() => {
    const loads = new LoadSystem(rapier, world, PALLETS)
    loads.onMoved = ({ body, config, index }) => {
      if (!pallets.current || !films.current || !cartons.current) return
      pallets.current.setMatrixAt(index, bodyPose(body, pose))
      const height = goodsHeight(config)
      local.makeTranslation(0, PALLET.height + height / 2, 0).scale(scale.set(0.8, height + 0.01, 1.2)).premultiply(pose)
      films.current.setMatrixAt(index, local)
      CARTONS[index].forEach((at, i) => {
        cartons.current!.setMatrixAt(FIRST_CARTON[index] + i, local.makeTranslation(...at).premultiply(pose))
      })
      for (const mesh of [pallets, films, cartons]) mesh.current!.instanceMatrix.needsUpdate = true
    }
    loads.units.forEach(loads.onMoved)
    const rig = rigRef.current
    rig.loads = loads
    return () => {
      rig.loads = null
      loads.dispose()
    }
  }, [rapier, world, rigRef])

  return (
    <>
      <instancedMesh ref={pallets} args={[palletGeometry, wood, PALLETS.length]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={cartons} args={[cartonGeometry, cardboard, CARTON_COUNT]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={films} args={[unitBox, film, PALLETS.length]} frustumCulled={false} />
    </>
  )
}
