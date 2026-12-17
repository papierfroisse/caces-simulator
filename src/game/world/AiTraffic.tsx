import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, type Group } from 'three'
import { box, merge, roundedBox } from '../engine/geometry'
import { materials } from '../vehicle/model/materials'
import { AISLES } from './layout'

const aiBody = merge([
  roundedBox([0.85, 0.78, 1.2], 0.06, [0, 0.5, 0.3]),
  roundedBox([0.78, 0.55, 0.12], 0.03, [0, 0.78, -0.35]),
  ...[1, -1].map((s) => box([0.12, 0.06, 1.15], [s * 0.2, 0.07, -0.95])),
])

const aiLoad = box([0.8, 0.9, 1.2], [0, 0.62, -0.95])

interface Route {
  z: number
  minX: number
  maxX: number
  speed: number
  phase: number
}

/** Two autonomous warehouse trucks cruising the central cross-aisle tunnel and the north boulevard. */
const ROUTES: readonly Route[] = [
  { z: AISLES.centreZ, minX: -52, maxX: 66, speed: 3.1, phase: 0.25 },
  { z: 25.5, minX: -54, maxX: 64, speed: 2.7, phase: 0.72 },
]

/** Ambient AI forklifts with red safety floor crosses to bring warehouse coactivity to life. */
export function AiTraffic() {
  const refs = useRef<(Group | null)[]>([])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ROUTES.forEach((route, i) => {
      const group = refs.current[i]
      if (!group) return
      const span = route.maxX - route.minX
      const cycle = (t * route.speed) / span + route.phase
      const pingPong = cycle % 2
      const goingPos = pingPong < 1
      const u = goingPos ? pingPong : 2 - pingPong
      group.position.set(route.minX + u * span, 0, route.z)
      group.rotation.y = goingPos ? Math.PI / 2 : -Math.PI / 2
    })
  })

  return (
    <>
      {ROUTES.map((route, i) => (
        <group key={route.z} ref={(g) => void (refs.current[i] = g)} position={[route.minX, 0, route.z]}>
          <mesh geometry={aiBody} material={materials.paint} castShadow receiveShadow />
          <mesh geometry={aiLoad} castShadow receiveShadow>
            <meshStandardMaterial color="#b48a5a" roughness={0.9} />
          </mesh>
          {/* Flashing amber beacon */}
          <mesh position={[0.28, 1.32, 0.65]} material={materials.beacon}>
            <cylinderGeometry args={[0.045, 0.05, 0.09, 12]} />
          </mesh>
          {/* Vivid red safety floor cross + real spill light (matching real warehouse traffic) */}
          <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[2.6, 0.14]} />
            <meshBasicMaterial color="#ff2018" transparent opacity={0.75} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.012, 1.4]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.14, 2.8]} />
            <meshBasicMaterial color="#ff2018" transparent opacity={0.75} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  )
}
