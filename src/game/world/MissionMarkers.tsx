import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, type Group, type Mesh } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { currentOrderTarget } from '../wms/pickingOrders'

/** Floating 3D beacon highlighting the active WMS pickup or drop-off location (Cat. 3 or Cat. 1A). */
export function MissionMarkers() {
  const mission = useGameStore((s) => s.mission)
  const pickingOrder = useGameStore((s) => s.pickingOrder)
  const vehicleType = useGameStore((s) => s.vehicleType)
  const place = useGameStore((s) => s.place)
  const phase = useGameStore((s) => s.phase)
  const chevron = useRef<Group>(null)
  const ring = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (chevron.current) {
      chevron.current.position.y = 1.65 + Math.sin(t * 3.5) * 0.16
      chevron.current.rotation.y = t * 1.4
    }
    if (ring.current) {
      const s = 1 + Math.sin(t * 4) * 0.08
      ring.current.scale.set(s, s, 1)
    }
  })

  if (phase !== 'driving' || place !== 'warehouse') return null

  let pos: readonly [number, number, number] | null = null
  let color = '#ff9f1c'
  let isZone = false
  let aisleOffsetX = 0

  if (vehicleType === 'cat1a' && pickingOrder) {
    const target = currentOrderTarget(pickingOrder)
    pos = target.position
    isZone = target.isZone
    color = target.isZone ? '#2ecc71' : '#ff9f1c'
    if (target.palletId) {
      // Offset the marker into the aisle right in front of the ground pallet so it is never hidden by level 1
      aisleOffsetX = target.palletId.includes('L-') ? -1.15 : 1.15
    }
  } else if (mission && mission.status !== 'done') {
    const picking = mission.status === 'pickup'
    pos = picking ? mission.fromPos : mission.toPos
    color = picking ? '#ff9f1c' : '#2ecc71'
    isZone = !picking && mission.type === 'shipping'
  }

  if (!pos) return null
  const [x, y, z] = pos
  const padW = isZone ? 2.6 : 1.3
  const padL = isZone ? 2.6 : 1.5

  return (
    <group position={[x + aisleOffsetX, y + 0.03, z]}>
      {/* Glowing target pad */}
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[padW, padL]} />
        <meshBasicMaterial color={color} transparent opacity={0.48} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Vertical light pillar so the target is visible down a long aisle */}
      <mesh position-y={2.4}>
        <cylinderGeometry args={[0.06, 0.32, 4.8, 12, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Rotating floating diamond pointer */}
      <group ref={chevron} position-y={1.65}>
        <mesh rotation-z={Math.PI}>
          <coneGeometry args={[0.3, 0.58, 4]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}
