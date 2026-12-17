import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { GROUPS } from '../engine/collisionGroups'
import { box, merge } from '../engine/geometry'
import { FloorMarking } from './FloorMarking'
import { TABLES, ZONES } from './layout'

const TABLE_HEIGHT = 0.9

/** Areas an order goes through between picking and shipping, with their workbenches. */
export function ProcessZones() {
  const { tops, legs } = useMemo(
    () => ({
      tops: merge(TABLES.map(([x, z, w, d]) => box([w, 0.04, d], [x, TABLE_HEIGHT - 0.02, z]))),
      legs: merge(
        TABLES.flatMap(([x, z, w, d]) => [
          ...[-1, 1].flatMap((i) =>
            [-1, 1].map((k) => box([0.05, TABLE_HEIGHT, 0.05], [x + i * (w / 2 - 0.05), TABLE_HEIGHT / 2, z + k * (d / 2 - 0.05)])),
          ),
          box([w - 0.1, 0.03, d - 0.1], [x, 0.3, z]),
        ]),
      ),
    }),
    [],
  )
  return (
    <>
      {ZONES.map(({ title, x, z, width, length, color }) => (
        <FloorMarking key={title} x={x} z={z} width={width} length={length} color={color} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {TABLES.map(([x, z, w, d]) => (
          <CuboidCollider
            key={x}
            args={[w / 2, TABLE_HEIGHT / 2, d / 2]}
            position={[x, TABLE_HEIGHT / 2, z]}
            collisionGroups={GROUPS.structure}
          />
        ))}
      </RigidBody>
      <mesh geometry={tops} castShadow receiveShadow>
        <meshStandardMaterial color="#c9b188" roughness={0.6} />
      </mesh>
      <mesh geometry={legs} castShadow>
        <meshStandardMaterial color="#4a5157" roughness={0.5} metalness={0.5} />
      </mesh>
    </>
  )
}
