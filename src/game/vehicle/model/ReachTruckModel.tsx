import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, MeshStandardMaterial, type Group } from 'three'
import { useGameStore } from '../../../store/useGameStore'
import { box, cylinder, merge, roundedBox } from '../../engine/geometry'
import { REACH_SPEC } from '../reachSpec'
import type { TruckRig } from '../truckRig'
import { materials } from './materials'

const polyMat = new MeshStandardMaterial({ color: '#e68a1e', roughness: 0.55, metalness: 0.1 })
const screenMat = new MeshStandardMaterial({ color: '#0d2236', emissive: '#2288e0', emissiveIntensity: 1.0, roughness: 0.25 })

/** Main painted body: compact rear counterweight + sculpted side cabin shell + thick support arm housings. */
const bodyPaint = merge([
  // Rear drive/battery chassis block
  roundedBox([1.22, 0.96, 1.02], 0.06, [0, 0.56, -0.52]),
  // Upper rear hood cowling
  roundedBox([1.14, 0.24, 0.52], 0.04, [0, 1.12, -0.76]),
  // Right-side operator console pod (driver sits sideways facing +X)
  roundedBox([0.36, 0.62, 0.68], 0.04, [-0.42, 0.95, -0.22]),
  // Two heavy forward straddle support arms (longerons)
  ...[1, -1].map((s) => roundedBox([0.16, 0.24, 1.38], 0.02, [s * 0.53, 0.18, 0.42])),
  // Front rounded wheel guards at the tips of the support arms
  ...[1, -1].map((s) => roundedBox([0.18, 0.28, 0.3], 0.04, [s * 0.53, 0.18, 1.14])),
])

/** Anthracite chassis skirt, cab floor, sideways suspension seat, armrest, and overhead guard cage. */
const bodyDark = merge([
  // Heavy lower rear bumper & chassis skirt
  roundedBox([1.26, 0.18, 1.06], 0.04, [0, 0.14, -0.52]),
  // Entry step & cab floor
  box([0.78, 0.06, 0.82], [0.16, 0.32, -0.35]),
  // Sideways operator seat (facing +X, left side of truck)
  roundedBox([0.44, 0.1, 0.46], 0.03, [-0.14, 0.86, -0.46]),
  roundedBox([0.1, 0.54, 0.42], 0.03, [-0.36, 1.16, -0.46]),
  // Ergonomic mini-lever armrest on the driver's right (towards +Z)
  roundedBox([0.28, 0.08, 0.14], 0.02, [-0.12, 1.06, -0.18]),
  // Overhead guard pillars (3-post high-visibility asymmetric reach-truck cage)
  box([0.075, 1.56, 0.085], [-0.54, 1.46, -0.94], [0, 0, -0.05]),
  box([0.075, 1.56, 0.085], [0.54, 1.46, -0.94], [0, 0, 0.05]),
  box([0.075, 1.56, 0.085], [-0.54, 1.46, 0.02], [0.06, 0, -0.04]),
  // Clear-view roof frame + angled overhead anti-drop slats
  box([1.14, 0.06, 0.08], [0, 2.24, -0.94]),
  box([1.14, 0.06, 0.08], [0, 2.24, 0.04]),
  ...[1, -1].map((s) => box([0.07, 0.06, 1.04], [s * 0.53, 2.24, -0.45])),
  ...[-0.78, -0.62, -0.46, -0.3, -0.14].map((z) => box([1.04, 0.05, 0.022], [0, 2.24, z], [0.22, 0, 0])),
  // Recessed reach rails inside the support arms
  ...[1, -1].map((s) => box([0.04, 0.1, 1.1], [s * 0.42, 0.18, 0.42])),
])

/** Small polyurethane support-arm load rollers (Ø 285 mm) + rear drive wheel tucked under chassis. */
const rollersPoly = merge([
  ...[1, -1].map((s) => cylinder(0.14, 0.1, [s * 0.53, 0.14, 1.12], [0, 0, Math.PI / 2], 18)),
  cylinder(0.17, 0.14, [-0.26, 0.17, -0.82], [0, 0, Math.PI / 2], 18),
])

/** 3-stage triplex mast: outer fixed stage, middle stage, inner stage, and fork carriage. */
const outerStage = merge([
  ...[1, -1].map((s) => box([0.085, 2.75, 0.14], [s * 0.36, 1.45, 0])),
  box([0.74, 0.12, 0.1], [0, 0.32, -0.02]),
  box([0.74, 0.1, 0.08], [0, 2.76, -0.02]),
  // Reach carriage slide shoes riding inside the support arm rails
  ...[1, -1].map((s) => box([0.1, 0.18, 0.34], [s * 0.4, 0.18, -0.08])),
  // Twin hydraulic lift cylinders
  ...[1, -1].map((s) => cylinder(0.036, 2.4, [s * 0.28, 1.32, -0.05], undefined, 12)),
])

const midStage = merge([
  ...[1, -1].map((s) => box([0.072, 2.65, 0.11], [s * 0.29, 1.44, 0.02])),
  box([0.6, 0.09, 0.08], [0, 2.7, 0.02]),
])

const innerStage = merge([
  ...[1, -1].map((s) => box([0.06, 2.55, 0.09], [s * 0.23, 1.42, 0.04])),
  box([0.48, 0.08, 0.07], [0, 2.64, 0.04]),
  // Free-lift center cylinder
  cylinder(0.034, 2.1, [0, 1.2, 0.02], undefined, 12),
])

const carriageGeo = merge([
  // Top & bottom fork bars
  box([0.86, 0.09, 0.05], [0, 0.42, 0.07]),
  box([0.86, 0.09, 0.05], [0, 0.06, 0.07]),
  // Load backrest grille
  ...[1, -1].map((s) => box([0.04, 0.92, 0.04], [s * 0.41, 0.48, 0.07])),
  ...[0.62, 0.78, 0.94].map((y) => box([0.86, 0.035, 0.03], [0, y, 0.07])),
  // Two steel fork blades + vertical shanks
  ...[1, -1].flatMap((s) => [
    box([REACH_SPEC.forkWidth, 0.44, 0.04], [s * REACH_SPEC.forkHalfSpread, 0.22, 0.11]),
    box([REACH_SPEC.forkWidth, REACH_SPEC.forkThickness, REACH_SPEC.forkLength], [
      s * REACH_SPEC.forkHalfSpread,
      -REACH_SPEC.forkThickness / 2,
      0.13 + REACH_SPEC.forkLength / 2,
    ]),
  ]),
])

const miniWheelGeo = merge([
  cylinder(0.018, 0.12, [0, 0, 0]),
  cylinder(0.095, 0.02, [0, 0.06, 0], undefined, 18),
  cylinder(0.015, 0.06, [0.06, 0.09, 0]),
])

/** Detailed Category 5 Reach Truck with animated 3-stage triplex mast (6.3 m) and sliding reach mechanism. */
export function ReachTruckModel({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const reachGroup = useRef<Group>(null)
  const midRef = useRef<Group>(null)
  const innerRef = useRef<Group>(null)
  const carriageRef = useRef<Group>(null)
  const steeringRef = useRef<Group>(null)
  const safetyLights = useRef<Group>(null)

  useFrame(({ clock }) => {
    const { mast, reach, steerAngle } = rigRef.current
    if (reachGroup.current) {
      reachGroup.current.position.z = REACH_SPEC.retractedFaceZ - 0.13 + reach
      reachGroup.current.rotation.x = -mast.tilt
    }
    // Triplex mast staging: free lift up to 1.6 m, then middle + inner stages rise smoothly to 6.3 m
    const overFree = Math.max(0, mast.lift - 1.5)
    if (midRef.current) midRef.current.position.y = overFree * 0.42
    if (innerRef.current) innerRef.current.position.y = overFree * 0.84
    if (carriageRef.current) carriageRef.current.position.y = REACH_SPEC.loweredTop + mast.lift
    if (steeringRef.current) steeringRef.current.rotation.y = steerAngle * 4

    const { phase, keyOn } = useGameStore.getState()
    const active = phase === 'driving' && keyOn
    materials.beacon.emissiveIntensity = active && clock.elapsedTime % 1 < 0.15 ? 6 : 0.3
    if (safetyLights.current) safetyLights.current.visible = active
  })

  return (
    <>
      <mesh geometry={bodyPaint} material={materials.paint} castShadow receiveShadow />
      <mesh geometry={bodyDark} material={materials.darkPaint} castShadow receiveShadow />
      <mesh geometry={rollersPoly} material={polyMat} castShadow />

      {/* 360° mini steering wheel on left side of sideways cab */}
      <group ref={steeringRef} position={[0.14, 1.06, -0.68]} rotation={[0.35, 0, -0.4]}>
        <mesh geometry={miniWheelGeo} material={materials.plastic} />
      </group>

      {/* Height preselector & fork-camera colour display */}
      <mesh position={[-0.22, 1.38, -0.02]} rotation={[-0.25, Math.PI * 0.78, 0, 'YXZ']} material={screenMat}>
        <planeGeometry args={[0.2, 0.13]} />
      </mesh>

      {/* Overhead LED worklights & amber strobe beacon */}
      {[0.38, -0.38].map((x) => (
        <mesh key={x} position={[x, 2.22, 0.08]} material={materials.headlight}>
          <boxGeometry args={[0.12, 0.055, 0.04]} />
        </mesh>
      ))}
      <mesh position={[0.42, 2.34, -0.88]} material={materials.beacon}>
        <cylinderGeometry args={[0.045, 0.052, 0.1, 14]} />
      </mesh>

      {/* Sliding Triplex Reach Mast */}
      <group ref={reachGroup} position={[0, 0, REACH_SPEC.retractedFaceZ - 0.13]}>
        <mesh geometry={outerStage} material={materials.darkPaint} castShadow receiveShadow />
        <group ref={midRef}>
          <mesh geometry={midStage} material={materials.steel} castShadow />
        </group>
        <group ref={innerRef}>
          <mesh geometry={innerStage} material={materials.steel} castShadow />
        </group>
        <group ref={carriageRef} position={[0, REACH_SPEC.loweredTop, 0]}>
          <mesh geometry={carriageGeo} material={materials.wornSteel} castShadow receiveShadow />
        </group>
      </group>

      {/* Red safety floor laser zone + rear BlueSpot + vivid red rack spill light */}
      <group ref={safetyLights} visible={false} position-y={0.008}>
        {([1, -1] as const).map((side) => (
          <mesh key={side} position={[side * 1.1, 0, 0.05]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.06, 2.7]} />
            <meshBasicMaterial color="#ff2020" transparent opacity={0.72} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, -1.6]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.26, 0.06]} />
          <meshBasicMaterial color="#ff2020" transparent opacity={0.72} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -3.2]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.32, 24]} />
          <meshBasicMaterial color="#1f88ff" transparent opacity={0.62} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 0.38, 0.1]} color="#ff1810" intensity={14} distance={7} decay={2} />
      </group>
    </>
  )
}
