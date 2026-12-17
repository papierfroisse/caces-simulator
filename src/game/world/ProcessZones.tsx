import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { Mesh } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { box, cylinder, merge, roundedBox } from '../engine/geometry'
import { FloorMarking } from './FloorMarking'
import { TABLES, ZONES } from './layout'

const TABLE_HEIGHT = 0.9

/** 3D rotary stretch-wrapper ("Filmeuse") standing in the EMBALLAGE zone (x = 9, z = 34). */
function StretchWrapper({ x, z }: { x: number; z: number }) {
  const carriage = useRef<Mesh>(null)
  const mast = useMemo(
    () =>
      merge([
        // Vertical steel column
        box([0.28, 2.55, 0.24], [0, 1.28, 1.35]),
        // Base plate
        box([0.65, 0.08, 0.65], [0, 0.04, 1.35]),
        // Control panel box on side
        roundedBox([0.22, 0.42, 0.28], 0.02, [0.24, 1.35, 1.35]),
      ]),
    [],
  )

  useFrame(({ clock }) => {
    if (carriage.current) {
      carriage.current.position.y = 0.85 + Math.sin(clock.elapsedTime * 1.4) * 0.45
    }
  })

  return (
    <group position={[x, 0, z]}>
      {/* Low-profile rotary turntable (drivable) */}
      <mesh position={[0, 0.025, 0]} receiveShadow>
        <cylinderGeometry args={[1.15, 1.22, 0.05, 32]} />
        <meshStandardMaterial color="#3c434a" roughness={0.45} metalness={0.7} />
      </mesh>
      {/* Safety yellow ring around turntable */}
      <mesh position={[0, 0.008, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[1.22, 1.36, 32]} />
        <meshStandardMaterial color="#e0b020" roughness={0.65} />
      </mesh>
      {/* Wrapper steel mast */}
      <mesh geometry={mast} castShadow receiveShadow>
        <meshStandardMaterial color="#1f4f8f" roughness={0.45} metalness={0.4} />
      </mesh>
      {/* Animated film roll carriage */}
      <mesh ref={carriage} position={[0, 0.85, 1.1]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.52, 18]} />
        <meshPhysicalMaterial color="#eef4fa" roughness={0.14} clearcoat={1} transparent opacity={0.78} />
      </mesh>
      {/* Status beacon on top of mast */}
      <mesh position={[0, 2.63, 1.35]}>
        <cylinderGeometry args={[0.045, 0.045, 0.12, 12]} />
        <meshStandardMaterial color="#2ecc71" emissive="#2ecc71" emissiveIntensity={1.6} />
      </mesh>
    </group>
  )
}

/** Control scale & scanner station (CONTRÔLE) + SSCC printer station (ÉTIQUETAGE). */
function StationEquipment() {
  const { scales, monitors, screens, printers } = useMemo(() => {
    const scaleGeos = [box([2.2, 0.04, 2.2], [35, 0.02, 34])]
    const monitorGeos = [
      // Control station kiosk
      cylinder(0.035, 1.35, [35, 0.68, 37.9]),
      roundedBox([0.52, 0.34, 0.06], 0.02, [35, 1.4, 37.85]),
      // Labeling station kiosk
      cylinder(0.035, 1.35, [-16, 0.68, 37.9]),
      roundedBox([0.52, 0.34, 0.06], 0.02, [-16, 1.4, 37.85]),
    ]
    const screenGeos = [
      box([0.46, 0.28, 0.01], [35, 1.4, 37.81]),
      box([0.46, 0.28, 0.01], [-16, 1.4, 37.81]),
    ]
    const printerGeos = [
      // Thermal SSCC label printers on the ÉTIQUETAGE workbenches
      roundedBox([0.36, 0.28, 0.42], 0.02, [-12, TABLE_HEIGHT + 0.14, 38.6]),
      roundedBox([0.36, 0.28, 0.42], 0.02, [-20, TABLE_HEIGHT + 0.14, 38.6]),
    ]
    return {
      scales: merge(scaleGeos),
      monitors: merge(monitorGeos),
      screens: merge(screenGeos),
      printers: merge(printerGeos),
    }
  }, [])

  return (
    <>
      <mesh geometry={scales} receiveShadow>
        <meshStandardMaterial color="#58616a" roughness={0.4} metalness={0.75} />
      </mesh>
      <mesh geometry={monitors} castShadow>
        <meshStandardMaterial color="#252a30" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh geometry={screens}>
        <meshStandardMaterial color="#183854" emissive="#2a88d8" emissiveIntensity={1.1} roughness={0.25} />
      </mesh>
      <mesh geometry={printers} castShadow>
        <meshStandardMaterial color="#d8dde2" roughness={0.45} />
      </mesh>
    </>
  )
}

/** Areas an order goes through between picking and shipping, with workbenches, wrapper, scales and printers. */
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
        {/* Stretch-wrapper column collider */}
        <CuboidCollider args={[0.25, 1.3, 0.25]} position={[9, 1.3, 35.35]} collisionGroups={GROUPS.structure} />
      </RigidBody>
      <mesh geometry={tops} castShadow receiveShadow>
        <meshStandardMaterial color="#c9b188" roughness={0.6} />
      </mesh>
      <mesh geometry={legs} castShadow>
        <meshStandardMaterial color="#4a5157" roughness={0.5} metalness={0.5} />
      </mesh>
      <StretchWrapper x={9} z={34} />
      <StationEquipment />
    </>
  )
}
