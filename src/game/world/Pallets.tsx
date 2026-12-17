import { useMemo, type RefObject } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { box, merge, roundedBox } from '../engine/geometry'
import { cardboardTexture, woodTexture } from '../engine/textures'
import type { TruckRig } from '../vehicle/truckRig'
import { PALLET, PALLETS, type PalletConfig } from './palletSpec'

const { width, length, height, boardThickness: board, blockHeight, entryTop } = PALLET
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

/** Euro pallet: 3 bottom boards, 9 blocks, 3 stringers, 5 deck boards. */
const palletGeometry = merge([
  ...BLOCK_X.map((x, i) => box([BLOCK_WIDTHS[i], board, length], [x, board / 2, 0])),
  ...BLOCK_X.flatMap((x, i) =>
    BLOCK_Z.map((z) => box([BLOCK_WIDTHS[i], blockHeight, 0.145], [x, board + blockHeight / 2, z])),
  ),
  ...BLOCK_Z.map((z) => box([width, board, 0.145], [0, entryTop + board / 2, z])),
  ...DECK_BOARDS.map(([x, w]) => box([w, board, length], [x, height - board / 2, 0])),
])

function Pallet({ config, rigRef }: { config: PalletConfig; rigRef: RefObject<TruckRig> }) {
  const { goods } = config
  const cartons = useMemo(() => {
    const layers = Math.round(goods.height / 0.25)
    const layer = goods.height / layers
    return merge(
      Array.from({ length: layers * 6 }, (_, i) => {
        const x = (i % 2) - 0.5
        const z = (Math.floor(i / 2) % 3) - 1
        const y = Math.floor(i / 6) + 0.5
        return roundedBox([0.388, layer - 0.006, 0.388], 0.008, [x * 0.394, height + y * layer, z * 0.394])
      }),
    )
  }, [goods.height])

  return (
    <RigidBody
      ref={(body) => {
        if (body) rigRef.current.pallets.set(config.id, { config, body })
        else rigRef.current.pallets.delete(config.id)
      }}
      colliders={false}
      position={config.position}
      rotation={[0, config.rotationY, 0]}
      collisionGroups={GROUPS.pallet}
      friction={0.7}
    >
      <CuboidCollider
        args={[width / 2, (height - entryTop) / 2, length / 2]}
        position={[0, (height + entryTop) / 2, 0]}
        mass={PALLET.mass / 2}
      />
      {BLOCK_X.map((x, i) => (
        <CuboidCollider
          key={`board${x}`}
          args={[BLOCK_WIDTHS[i] / 2, board / 2, length / 2]}
          position={[x, board / 2, 0]}
          mass={PALLET.mass / 6}
        />
      ))}
      {BLOCK_X.flatMap((x, i) =>
        BLOCK_Z.map((z) => (
          <CuboidCollider
            key={`block${x}${z}`}
            args={[BLOCK_WIDTHS[i] / 2, blockHeight / 2, 0.0725]}
            position={[x, board + blockHeight / 2, z]}
            density={0}
          />
        )),
      )}
      <CuboidCollider
        args={[0.39, goods.height / 2, 0.59]}
        position={[0, height + goods.height / 2, 0]}
        mass={goods.mass}
      />
      <mesh geometry={palletGeometry} material={wood} castShadow receiveShadow />
      <mesh geometry={cartons} material={cardboard} castShadow receiveShadow />
      <mesh material={film} position={[0, height + goods.height / 2, 0]}>
        <boxGeometry args={[0.8, goods.height + 0.01, 1.2]} />
      </mesh>
    </RigidBody>
  )
}

export const Pallets = ({ rigRef }: { rigRef: RefObject<TruckRig> }) =>
  PALLETS.map((config) => <Pallet key={config.id} config={config} rigRef={rigRef} />)
