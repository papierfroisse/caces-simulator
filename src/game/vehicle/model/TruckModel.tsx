import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, CatmullRomCurve3, DoubleSide, Vector3, type BufferGeometry, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { useGameStore } from '../../../store/useGameStore'
import { box, cylinder, merge, roundedBox } from '../../engine/geometry'
import { readDriveInput } from '../../input/keyboard'
import { innerStageRise } from '../mastModel'
import type { TruckRig } from '../truckRig'
import { FORKS, MAST, TRUCK } from '../truckSpec'
import { buildChassis, buildMiniLever, buildSteeringWheel } from './chassisGeometry'
import { createDashboardDisplay } from './dashboardDisplay'
import {
  buildCarriage,
  buildFork,
  buildForkLock,
  buildInnerMast,
  buildOuterMast,
  CARRIAGE_HOOK_Y,
  CHAIN_ANCHOR_Y,
  CHAIN_FRONT_Z,
  CHAIN_REAR_Z,
  CHAIN_X,
  HOSE_X,
  PULLEY_Y,
} from './mastGeometry'
import { materials } from './materials'
import { buildTornSector, buildWheel } from './wheelGeometry'

materials.rim.side = DoubleSide

type Parts = Partial<Record<keyof typeof materials, BufferGeometry>>

function PartMeshes({ parts }: { parts: Parts }) {
  return Object.entries(parts).map(([name, geometry]) => (
    <mesh key={name} geometry={geometry} material={materials[name as keyof typeof materials]} castShadow receiveShadow />
  ))
}

const chassis = buildChassis()
const outerMast = buildOuterMast()
const innerMast = buildInnerMast()
const carriage = buildCarriage()
const fork = buildFork()
const forkLock = buildForkLock()
const steeringWheel = buildSteeringWheel()
const miniLever = buildMiniLever()
const wheels = {
  front: buildWheel(TRUCK.frontWheel.radius, TRUCK.frontWheel.width, 20),
  rear: buildWheel(TRUCK.rearWheel.radius, TRUCK.rearWheel.width, 17),
}
const tornWheel = buildWheel(TRUCK.frontWheel.radius, TRUCK.frontWheel.width, 20, true)
const tornSector = buildTornSector(TRUCK.frontWheel.radius, TRUCK.frontWheel.width)

const CHAIN_PITCH = 0.032
const chainStrip = box([0.036, 1, 0.016], [0, 0, 0])
/** Unit-height slack chain, bowing out instead of hanging straight. */
const SLACK_LINKS = 46
const slackCurve = new CatmullRomCurve3([
  new Vector3(0, 1, 0),
  new Vector3(-0.012, 0.75, 0.02),
  new Vector3(-0.065, 0.35, 0.06),
  new Vector3(-0.03, 0.1, 0.05),
  new Vector3(0, 0, 0),
])
const slackChain = merge(
  slackCurve.getSpacedPoints(SLACK_LINKS).map(({ x, y, z }, i) => box([i % 2 ? 0.034 : 0.026, 0.021, 0.012], [x, y, z])),
)
const hoseRun = cylinder(0.009, 1, [0, 0, 0], undefined, 10)
const hoseBulge = roundedBox([0.048, 0.11, 0.046], 0.022, [0, 0, 0])
/** Outer cover split open on the bulge, showing the braid. */
const hoseSplit = merge([
  roundedBox([0.016, 0.06, 0.012], 0.005, [0.004, 0.004, 0.0205]),
  roundedBox([0.01, 0.03, 0.01], 0.004, [0.012, -0.026, 0.0205], [0, 0, 0.5]),
])
const cylinderLeak = merge([
  // On the side facing the driver, running down from the rod seal
  cylinder(0.0425, 0.06, [0.235, 1.845, 1.03]),
  roundedBox([0.036, 0.42, 0.014], 0.006, [0.23, 1.63, 0.999]),
  roundedBox([0.016, 0.5, 0.012], 0.005, [0.218, 1.4, 1.001]),
  roundedBox([0.012, 0.34, 0.012], 0.005, [0.243, 1.34, 0.998]),
])

/** Wheel with its outer face towards `side` (+1 = left). */
export function WheelModel({ axle, side, damaged }: { axle: 'front' | 'rear'; side: 1 | -1; damaged?: boolean }) {
  return (
    <group rotation-y={side === 1 ? 0 : Math.PI}>
      <PartMeshes parts={damaged ? tornWheel : wheels[axle]} />
      {damaged && <mesh geometry={tornSector} material={materials.tornRubber} castShadow receiveShadow />}
    </group>
  )
}

/** Stretches a vertical run (chain or hose) between two heights. */
function setRun(mesh: Mesh | null, bottom: number, top: number) {
  if (!mesh) return
  const length = Math.max(0.01, top - bottom)
  mesh.position.y = (top + bottom) / 2
  mesh.scale.y = length
  const map = (mesh.material as MeshStandardMaterial).map
  if (map) map.repeat.y = length / CHAIN_PITCH
}

/** Everything bolted to the truck body except the wheels. Follows the rig, never drives it. */
export function TruckModel({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const defects = useGameStore((s) => s.defects)
  const mast = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const carriageRef = useRef<Group>(null)
  const steering = useRef<Group>(null)
  const liftLever = useRef<Group>(null)
  const tiltLever = useRef<Group>(null)
  const frontRuns = useRef<(Mesh | null)[]>([])
  const rearRuns = useRef<(Mesh | null)[]>([])
  const safetyLights = useRef<Group>(null)

  const display = useMemo(() => createDashboardDisplay(), [])
  // Front and rear chain runs have different lengths, hence their own texture repeat.
  const chainMaterials = useMemo(
    () =>
      [0, 1].map(() => {
        const material = materials.chain.clone()
        material.map = material.map!.clone()
        return material
      }),
    [],
  )

  useEffect(() => {
    const draw = (s: ReturnType<typeof useGameStore.getState>) =>
      display.draw(s.telemetry, s.keyOn, s.parkingBrake, s.seatBelt)
    draw(useGameStore.getState())
    return useGameStore.subscribe((s, previous) => {
      if (
        s.telemetry !== previous.telemetry ||
        s.keyOn !== previous.keyOn ||
        s.parkingBrake !== previous.parkingBrake ||
        s.seatBelt !== previous.seatBelt
      )
        draw(s)
    })
  }, [display])

  useFrame(({ clock }) => {
    const { mast: state, steerAngle } = rigRef.current
    const rise = innerStageRise(state.lift)
    if (mast.current) mast.current.rotation.x = -state.tilt
    if (inner.current) inner.current.position.y = rise
    if (carriageRef.current) carriageRef.current.position.y = FORKS.loweredTop + state.lift
    // About five turns of the wheel from lock to lock
    if (steering.current) steering.current.rotation.y = (steerAngle / TRUCK.maxSteerAngle) * Math.PI * 5

    const pulley = PULLEY_Y + rise
    const hook = FORKS.loweredTop + state.lift + CARRIAGE_HOOK_Y
    frontRuns.current.forEach((m) => setRun(m, hook, pulley))
    rearRuns.current.forEach((m) => setRun(m, CHAIN_ANCHOR_Y, pulley))

    const input = readDriveInput()
    if (liftLever.current) liftLever.current.rotation.x = (Number(input.lower) - Number(input.raise)) * 0.35
    if (tiltLever.current) tiltLever.current.rotation.x = (Number(input.tiltForward) - Number(input.tiltBack)) * 0.35

    const { phase, keyOn } = useGameStore.getState()
    const flashing = phase === 'driving' && keyOn
    materials.beacon.emissiveIntensity = flashing && clock.elapsedTime % 1 < 0.15 ? 6 : 0.3
    if (safetyLights.current) safetyLights.current.visible = flashing
  })

  const has = (id: (typeof defects)[number]) => defects.includes(id)
  const forkUnlocked = has('fork-unlocked')

  return (
    <>
      <PartMeshes parts={chassis} />
      {([1, -1] as const).map((side) => (
        <mesh
          key={side}
          material={materials.decal}
          position={[side * (TRUCK.width / 2 + 0.002), 0.78, -0.75]}
          rotation-y={(side * Math.PI) / 2}
        >
          <planeGeometry args={[0.3, 0.15]} />
        </mesh>
      ))}

      {/* Driver's station */}
      <group position={[0, 1.155, 0.415]} rotation-x={-0.6}>
        <group ref={steering}>
          <mesh geometry={steeringWheel} material={materials.plastic} castShadow />
        </group>
      </group>
      <mesh material={display.material} position={[0.3, 1.128, 0.743]} rotation={[-0.45, Math.PI, 0, 'YXZ']}>
        <planeGeometry args={[0.215, 0.12]} />
      </mesh>
      {!has('plate-missing') && (
        <mesh material={materials.plate} position={[-0.2, 1.036, 0.785]} rotation={[-1.16, Math.PI, 0, 'YXZ']}>
          <planeGeometry args={[0.2, 0.133]} />
        </mesh>
      )}
      <group ref={liftLever} position={[-0.31, 1.2, 0.12]}>
        <mesh geometry={miniLever} material={materials.steel} />
      </group>
      <group ref={tiltLever} position={[-0.345, 1.2, 0.12]}>
        <mesh geometry={miniLever} material={materials.steel} />
      </group>

      {/* Projected floor safety zone (red side/rear lines + rear BlueSpot) */}
      <group ref={safetyLights} visible={false} position-y={0.008}>
        {([1, -1] as const).map((side) => (
          <mesh key={side} position={[side * 1.15, 0, -0.15]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.065, 2.6]} />
            <meshBasicMaterial color="#ff2020" transparent opacity={0.7} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, -1.65]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.36, 0.065]} />
          <meshBasicMaterial color="#ff2020" transparent opacity={0.7} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -3.5]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.34, 24]} />
          <meshBasicMaterial color="#1f88ff" transparent opacity={0.6} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        {/* Real red floor/rack spill light matching real warehouse safety lasers */}
        <pointLight position={[0, 0.35, -0.4]} color="#ff1a10" intensity={12} distance={6.5} decay={2} />
      </group>

      {/* Mast: pivots at its foot, so children are placed in truck coordinates minus the pivot */}
      <group ref={mast} position={[0, MAST.pivot.y, MAST.pivot.z]}>
        <group position={[0, -MAST.pivot.y, -MAST.pivot.z]}>
          <PartMeshes parts={outerMast} />
          {has('cylinder-leak') && <mesh geometry={cylinderLeak} material={materials.freshOil} />}
          <group ref={inner}>
            <PartMeshes parts={innerMast} />
          </group>
          {[CHAIN_X, -CHAIN_X].map((x, i) => (
            <group key={x}>
              <mesh
                ref={(m) => void (frontRuns.current[i] = m)}
                visible={!(has('chain-slack') && x < 0)}
                geometry={chainStrip}
                material={chainMaterials[0]}
                position={[x, 0, CHAIN_FRONT_Z]}
                castShadow
              />
              <mesh
                ref={(m) => void (rearRuns.current[i] = m)}
                geometry={chainStrip}
                material={chainMaterials[1]}
                position={[x, 0, CHAIN_REAR_Z]}
              />
            </group>
          ))}
          {has('chain-slack') && (
            <mesh
              geometry={slackChain}
              material={materials.steel}
              position={[-CHAIN_X, FORKS.loweredTop + CARRIAGE_HOOK_Y, CHAIN_FRONT_Z]}
              scale-y={PULLEY_Y - FORKS.loweredTop - CARRIAGE_HOOK_Y}
            />
          )}
          {[HOSE_X, -HOSE_X].map((x, i) => (
            <group key={x}>
              <mesh
                ref={(m) => void (frontRuns.current[i + 2] = m)}
                geometry={hoseRun}
                material={materials.rubber}
                position={[x, 0, CHAIN_FRONT_Z]}
              />
              <mesh
                ref={(m) => void (rearRuns.current[i + 2] = m)}
                geometry={hoseRun}
                material={materials.rubber}
                position={[x, 0, CHAIN_REAR_Z]}
              />
            </group>
          ))}
          {has('hose-damaged') && (
            <group position={[HOSE_X, 1.42, CHAIN_FRONT_Z]}>
              <mesh geometry={hoseBulge} material={materials.rubber} />
              <mesh geometry={hoseSplit} material={materials.tornRubber} />
            </group>
          )}
          <group ref={carriageRef} position={[0, FORKS.loweredTop, FORKS.faceZ]}>
            <PartMeshes parts={carriage} />
            <group position-x={FORKS.halfSpread}>
              <mesh geometry={fork} material={materials.wornSteel} castShadow receiveShadow />
              <mesh geometry={forkLock} material={materials.belt} />
            </group>
            <group
              position={[-FORKS.halfSpread - (forkUnlocked ? 0.07 : 0), 0, 0]}
              rotation-y={forkUnlocked ? -0.07 : 0}
            >
              <mesh geometry={fork} material={materials.wornSteel} castShadow receiveShadow />
              <mesh geometry={forkLock} material={materials.belt} position-y={forkUnlocked ? 0.045 : 0} />
            </group>
          </group>
        </group>
      </group>
    </>
  )
}
