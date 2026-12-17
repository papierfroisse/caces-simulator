import { useEffect, useMemo } from 'react'
import { MeshReflectorMaterial } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Vector2 } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { concreteNormalTexture, concreteRoughnessTexture, concreteTexture } from '../engine/textures'
import { Fittings } from './Fittings'
import { FloorMarking } from './FloorMarking'
import { DOCKS, HALL, HALL_HEIGHT, START } from './layout'
import { DROP_ZONE, TRAINING_PALLETS } from './palletSpec'
import { Docks } from './Docks'
import { ProcessZones } from './ProcessZones'

const { width: WIDTH, length: LENGTH } = HALL
const WALL_THICKNESS = 0.4
const DOOR = { width: 2.6, height: 2.8 } as const
const SOUTH = -LENGTH / 2

interface Panel {
  position: [number, number, number]
  size: [number, number, number]
}

/** South wall, with an opening in front of each trailer. */
function dockWall(): Panel[] {
  const openings = DOCKS.filter((d) => d.trailer).map(({ x }) => x).sort((a, b) => a - b)
  const z = SOUTH - WALL_THICKNESS / 2
  const edges = [-WIDTH / 2, ...openings.flatMap((x) => [x - DOOR.width / 2, x + DOOR.width / 2]), WIDTH / 2]
  const above = HALL_HEIGHT - DOOR.height
  return [
    ...Array.from({ length: edges.length / 2 }, (_, i): Panel => {
      const [from, to] = [edges[i * 2], edges[i * 2 + 1]]
      return { position: [(from + to) / 2, HALL_HEIGHT / 2, z], size: [to - from, HALL_HEIGHT, WALL_THICKNESS] }
    }),
    ...openings.map((x): Panel => ({ position: [x, DOOR.height + above / 2, z], size: [DOOR.width, above, WALL_THICKNESS] })),
  ]
}

const WALLS: Panel[] = [
  { position: [0, HALL_HEIGHT / 2, LENGTH / 2], size: [WIDTH, HALL_HEIGHT, WALL_THICKNESS] },
  { position: [WIDTH / 2, HALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, HALL_HEIGHT, LENGTH] },
  { position: [-WIDTH / 2, HALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, HALL_HEIGHT, LENGTH] },
  ...dockWall(),
]

/** Side of one concrete slab, m */
const SLAB = 4

const PUDDLES = [
  [0, 0, 0.24],
  [0.2, 0.13, 0.13],
  [-0.17, -0.16, 0.16],
  [0.34, -0.12, 0.05],
] as const

/** Oil leak under the parked truck, when the inspection calls for one. */
function OilStain() {
  const visible = useGameStore((s) => s.defects.includes('oil-stain'))
  const [x, , z] = START[useGameStore((s) => s.place)]
  if (!visible) return null
  return (
    <group position={[x + 0.5, 0.003, z - 0.05]} rotation-x={-Math.PI / 2}>
      {PUDDLES.map(([px, py, r], i) => (
        <mesh key={r} position={[px, py, i * 0.0005]} scale={[1.25, 1, 1]} receiveShadow>
          <circleGeometry args={[r, 32]} />
          <meshPhysicalMaterial color="#0b0906" roughness={0.06} clearcoat={1} />
        </mesh>
      ))}
    </group>
  )
}

/** The hall: concrete slabs, four walls, roof, signs and the painted zones of the exercise. */
export function Warehouse() {
  const concrete = useMemo(() => {
    const map = concreteTexture()
    const normalMap = concreteNormalTexture()
    const roughnessMap = concreteRoughnessTexture()
    for (const tex of [map, normalMap, roughnessMap]) tex.repeat.set(WIDTH / SLAB, LENGTH / SLAB)
    return { map, normalMap, roughnessMap, normalScale: new Vector2(0.3, 0.3) }
  }, [])
  useEffect(
    () => () => {
      concrete.map.dispose()
      concrete.normalMap.dispose()
      concrete.roughnessMap.dispose()
    },
    [concrete],
  )
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[WIDTH / 2, 0.5, LENGTH / 2]}
          position={[0, -0.5, 0]}
          friction={0.8}
          collisionGroups={GROUPS.floor}
        />
        <mesh receiveShadow rotation-x={-Math.PI / 2}>
          <planeGeometry args={[WIDTH, LENGTH]} />
          <MeshReflectorMaterial
            map={concrete.map}
            normalMap={concrete.normalMap}
            normalScale={concrete.normalScale}
            roughnessMap={concrete.roughnessMap}
            mirror={0.35}
            blur={[320, 120]}
            resolution={512}
            mixBlur={0.9}
            mixStrength={1.35}
            roughness={0.85}
            metalness={0.18}
            depthScale={0.4}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color="#b8bec2"
          />
        </mesh>
        {WALLS.map(({ position, size: [x, y, z] }) => (
          <group key={position.join()} position={position}>
            <CuboidCollider args={[x / 2, y / 2, z / 2]} friction={0.2} collisionGroups={GROUPS.structure} />
            <mesh receiveShadow>
              <boxGeometry args={[x, y, z]} />
              <meshStandardMaterial color="#adb5bc" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </RigidBody>
      {TRAINING_PALLETS.map(({ id, position: [x, , z], rotationY }) => {
        const turned = Math.abs(Math.sin(rotationY)) > 0.5
        return (
          <FloorMarking
            key={id}
            x={x}
            z={z}
            width={turned ? 1.8 : 1.4}
            length={turned ? 1.4 : 1.8}
            color="#e0b020"
          />
        )
      })}
      <FloorMarking
        x={DROP_ZONE.position[0]}
        z={DROP_ZONE.position[2]}
        width={DROP_ZONE.width}
        length={DROP_ZONE.length}
        color="#2f9e57"
      />
      <Docks />
      <ProcessZones />
      <Fittings />
      <OilStain />
    </>
  )
}
