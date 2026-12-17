import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { GROUPS } from '../engine/collisionGroups'
import { box, merge } from '../engine/geometry'
import { DOCKS, HALL, TRAILER } from './layout'

const SOUTH = -HALL.length / 2
/** Thickness of the trailer's walls, and of the hall's wall they are backed against */
const SKIN = 0.05
const WALL = 0.4
const { width, height, length } = TRAILER
const MIDDLE = SOUTH - WALL - length / 2

/** Sides, front and roof of a trailer, as centre and size. Its floor continues the one of the hall. */
const SHELL = [
  { at: [(width + SKIN) / 2, height / 2, MIDDLE], size: [SKIN, height, length] },
  { at: [-(width + SKIN) / 2, height / 2, MIDDLE], size: [SKIN, height, length] },
  { at: [0, height / 2, MIDDLE - length / 2], size: [width, height, SKIN] },
  { at: [0, height + SKIN / 2, MIDDLE], size: [width, SKIN, length] },
] as const

const FLOOR_LENGTH = length + WALL

/** Loading docks: trailers the truck can really drive into, closed doors elsewhere. */
export function Docks() {
  const { shells, floors, plates, stripes, shelters, doors, lanes } = useMemo(() => {
    const open = DOCKS.filter((d) => d.trailer)
    return {
      shells: merge(open.flatMap(({ x }) => SHELL.map(({ at, size }) => box(size, [x + at[0], at[1], at[2]])))),
      floors: merge(open.map(({ x }) => box([width, 0.02, length], [x, -0.009, MIDDLE]))),
      plates: merge(open.map(({ x }) => box([2.2, 0.006, 1.6], [x, 0.001, SOUTH + 0.4]))),
      stripes: merge(open.flatMap(({ x }) => [-1, 1].map((s) => box([0.1, 0.006, 2.6], [x + s * 1.2, 0.002, SOUTH + 0.9])))),
      shelters: merge(
        open.flatMap(({ x }) => [
          ...[-1, 1].map((s) => box([0.3, 3.1, 0.12], [x + s * 1.45, 1.55, SOUTH + 0.06])),
          box([3.2, 0.3, 0.12], [x, 2.95, SOUTH + 0.06]),
        ]),
      ),
      doors: merge(
        DOCKS.filter((d) => !d.trailer).flatMap(({ x }) =>
          Array.from({ length: 6 }, (_, i) => box([2.6, 0.45, 0.06], [x, 0.235 + i * 0.465, SOUTH + 0.04])),
        ),
      ),
      // Waiting lanes on each side of the way to the door
      lanes: merge(
        DOCKS.flatMap(({ x }) =>
          [-5.2, -2.3, 2.3, 5.2].map((dx) => box([0.08, 0.002, 5], [x + dx, 0.002, SOUTH + 6.5])),
        ),
      ),
    }
  }, [])
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {DOCKS.filter((d) => d.trailer).map(({ x }) => (
          <group key={x}>
            <CuboidCollider
              args={[width / 2 + 0.1, 0.5, FLOOR_LENGTH / 2]}
              position={[x, -0.5, SOUTH - FLOOR_LENGTH / 2]}
              friction={0.8}
              collisionGroups={GROUPS.floor}
            />
            {SHELL.map(({ at, size }) => (
              <CuboidCollider
                key={at.join()}
                args={[size[0] / 2, size[1] / 2, size[2] / 2]}
                position={[x + at[0], at[1], at[2]]}
                friction={0.2}
                collisionGroups={GROUPS.structure}
              />
            ))}
          </group>
        ))}
      </RigidBody>
      <mesh geometry={shells} receiveShadow>
        <meshStandardMaterial color="#d8dcde" roughness={0.7} />
      </mesh>
      <mesh geometry={floors} receiveShadow>
        <meshStandardMaterial color="#5a4a3a" roughness={0.85} />
      </mesh>
      <mesh geometry={plates} receiveShadow>
        <meshStandardMaterial color="#767d82" roughness={0.45} metalness={0.7} />
      </mesh>
      <mesh geometry={stripes} receiveShadow>
        <meshStandardMaterial color="#e0b020" roughness={0.7} />
      </mesh>
      <mesh geometry={shelters}>
        <meshStandardMaterial color="#17191b" roughness={0.9} />
      </mesh>
      <mesh geometry={doors} receiveShadow>
        <meshStandardMaterial color="#e6e9ea" roughness={0.6} />
      </mesh>
      <mesh geometry={lanes} receiveShadow>
        <meshStandardMaterial color="#e8eaeb" roughness={0.7} />
      </mesh>
    </>
  )
}
