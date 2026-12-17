import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useGameStore } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { box, merge } from '../engine/geometry'
import { concreteTexture } from '../engine/textures'
import { Fittings } from './Fittings'
import { DROP_ZONE, PALLETS } from './palletSpec'
import { HALL, HALL_HEIGHT, storedLevel } from './rackSpec'

const { width: WIDTH, length: LENGTH } = HALL
const WALL_HEIGHT = HALL_HEIGHT
const WALL_THICKNESS = 0.4

const WALLS: { position: [number, number, number]; size: [number, number, number] }[] = [
  { position: [0, WALL_HEIGHT / 2, LENGTH / 2], size: [WIDTH, WALL_HEIGHT, WALL_THICKNESS] },
  { position: [0, WALL_HEIGHT / 2, -LENGTH / 2], size: [WIDTH, WALL_HEIGHT, WALL_THICKNESS] },
  { position: [WIDTH / 2, WALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, WALL_HEIGHT, LENGTH] },
  { position: [-WIDTH / 2, WALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, WALL_HEIGHT, LENGTH] },
]

/** Side of one concrete slab, m */
const SLAB = 4

interface MarkingProps {
  x: number
  z: number
  width: number
  length: number
  color: string
}

/** Painted outline on the floor. */
function FloorMarking({ x, z, width, length, color }: MarkingProps) {
  const geometry = useMemo(() => {
    const line = 0.08
    return merge([
      box([width + line, 0.002, line], [0, 0, length / 2]),
      box([width + line, 0.002, line], [0, 0, -length / 2]),
      box([line, 0.002, length], [width / 2, 0, 0]),
      box([line, 0.002, length], [-width / 2, 0, 0]),
    ])
  }, [width, length])
  return (
    <mesh geometry={geometry} position={[x, 0.002, z]} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  )
}

const PUDDLES = [
  [0, 0, 0.24],
  [0.2, 0.13, 0.13],
  [-0.17, -0.16, 0.16],
  [0.34, -0.12, 0.05],
] as const

/** Oil leak under the parked truck, when the inspection calls for one. */
function OilStain() {
  const visible = useGameStore((s) => s.defects.includes('oil-stain'))
  if (!visible) return null
  return (
    <group position={[0.5, 0.003, -8.05]} rotation-x={-Math.PI / 2}>
      {PUDDLES.map(([x, y, r], i) => (
        <mesh key={r} position={[x, y, i * 0.0005]} scale={[1.25, 1, 1]} receiveShadow>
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
    const texture = concreteTexture()
    texture.repeat.set(WIDTH / SLAB, LENGTH / SLAB)
    return texture
  }, [])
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
          <meshStandardMaterial map={concrete} roughness={0.38} />
        </mesh>
        {WALLS.map(({ position, size: [x, y, z] }) => (
          <group key={position.join()} position={position}>
            <CuboidCollider args={[x / 2, y / 2, z / 2]} friction={0.2} collisionGroups={GROUPS.structure} />
            <mesh receiveShadow>
              <boxGeometry args={[x, y, z]} />
              <meshStandardMaterial color="#c9ced2" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </RigidBody>
      {PALLETS.filter(({ position }) => storedLevel(...position) === null).map(({ id, position: [x, , z], rotationY }) => {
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
      <Fittings />
      <OilStain />
    </>
  )
}
