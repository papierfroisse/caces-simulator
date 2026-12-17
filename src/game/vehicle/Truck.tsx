import { useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider } from '@react-three/rapier'
import { EcctrlVehicle, ShapeCastWheel, type EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { useGameStore } from '../../store/useGameStore'
import { readDriveInput } from '../input/keyboard'
import { buildCarConfig, buildWheelTuning, msToKmh, resolveDriveCommand } from './driveModel'
import { TRUCK } from './truckSpec'

const { body, wheel, halfTrack, wheelbase } = TRUCK
const tuning = buildWheelTuning()
const bodyY = body.groundClearance + body.height / 2

const MASS_PROPERTIES = {
  mass: TRUCK.mass,
  // Relative to the collider centre.
  centerOfMass: { x: 0, y: TRUCK.centerOfMassY - bodyY, z: 0 },
  principalAngularInertia: {
    x: (TRUCK.mass / 12) * (body.height ** 2 + body.length ** 2),
    y: (TRUCK.mass / 12) * (body.width ** 2 + body.length ** 2),
    z: (TRUCK.mass / 12) * (body.width ** 2 + body.height ** 2),
  },
  angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
}

const WHEELS = [
  { name: 'front-left', x: halfTrack, z: wheelbase / 2, rear: false },
  { name: 'front-right', x: -halfTrack, z: wheelbase / 2, rear: false },
  { name: 'rear-left', x: halfTrack, z: -wheelbase / 2, rear: true },
  { name: 'rear-right', x: -halfTrack, z: -wheelbase / 2, rear: true },
]

/** Phase 0 truck: a box on four wheels. Rapier owns its pose, the meshes only follow. */
export function Truck({ ref }: { ref: RefObject<EcctrlVehicleHandle | null> }) {
  const maxSpeedKmh = useGameStore((s) => s.settings.maxSpeedKmh)
  const acceleration = useGameStore((s) => s.settings.acceleration)
  const carConfig = useMemo(() => buildCarConfig(maxSpeedKmh, acceleration), [maxSpeedKmh, acceleration])

  useFrame(() => {
    const truck = ref.current
    if (!truck) return
    const speed = truck.currLinVel.dot(truck.bodyZAxis)
    truck.setMovement(resolveDriveCommand(readDriveInput(), speed))

    // Rounded, so the HUD only re-renders when the displayed value changes.
    const shown = Math.round(msToKmh(speed) * 10) / 10 || 0
    const store = useGameStore.getState()
    if (shown !== store.speedKmh) store.setSpeedKmh(shown)
  })

  return (
    <EcctrlVehicle ref={ref} carConfig={carConfig}>
      <CuboidCollider
        args={[body.width / 2, body.height / 2, body.length / 2]}
        position={[0, bodyY, 0]}
        massProperties={MASS_PROPERTIES}
        friction={0.3}
      />
      <mesh castShadow receiveShadow position={[0, bodyY, 0]}>
        <boxGeometry args={[body.width, body.height, body.length]} />
        <meshStandardMaterial color="#f2a900" roughness={0.6} />
      </mesh>
      {/* Dark band on the front face, to tell front from back */}
      <mesh position={[0, bodyY, body.length / 2]}>
        <boxGeometry args={[body.width * 0.9, 0.3, 0.04]} />
        <meshStandardMaterial color="#20262d" />
      </mesh>
      {WHEELS.map((w) => (
        <ShapeCastWheel
          key={w.name}
          name={w.name}
          position={[w.x, tuning.mountY, w.z]}
          driveWheel // all four for now: front-only drive runs out of grip at high acceleration
          steerWheel={w.rear}
          steerInvert={w.rear}
          brakeWheel
          rayShapeR={wheel.radius}
          rayShapeH={wheel.halfWidth}
          rayLength={TRUCK.suspension.travel}
          springK={tuning.springK}
          dampingC={tuning.dampingC}
          maxBrakeTorque={tuning.maxBrakeTorque}
          tireGripFactor={0.6}
          wheelModelRadius={wheel.radius}
        >
          <mesh castShadow rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[wheel.radius, wheel.radius, wheel.halfWidth * 2, 24]} />
            <meshStandardMaterial color="#20262d" roughness={0.9} />
          </mesh>
        </ShapeCastWheel>
      ))}
    </EcctrlVehicle>
  )
}
