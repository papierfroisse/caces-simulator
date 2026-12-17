import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, useAfterPhysicsStep, useRapier, type RapierCollider } from '@react-three/rapier'
import { EcctrlVehicle, ShapeCastWheel } from 'ecctrl/vehicle'
import { Euler, Matrix4, Quaternion, Vector3, type Group } from 'three'
import { useGameStore, type Telemetry } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { MAX_STEP } from '../engine/clock'
import { IDLE_INPUT, readDriveInput } from '../input/keyboard'
import { DROP_ZONE, PALLET, palletTotalMass } from '../world/palletSpec'
import { canLift, drainBattery } from './batteryModel'
import { buildCarConfig, buildWheelTuning, msToKmh, rearWheelAngle, resolveDriveCommand, stepSteering } from './driveModel'
import { assessEngagement, deckGap, type Engagement, type PalletInForkFrame } from './engagement'
import { forkHeight, stepMast } from './mastModel'
import { TruckModel, WheelModel } from './model/TruckModel'
import { bodyMatrix, forkMatrix, type PalletHandle, type TruckRig } from './truckRig'
import { FORKS, MAST, TRUCK } from './truckSpec'

const START_POSITION: [number, number, number] = [0, 0, -8]
/** Distance at which the pallet is considered to rest on the blades, or on the floor. */
const CONTACT_GAP = 0.005

const CHASSIS = { width: 1.1, bottom: 0.16, top: 1.03, rear: TRUCK.rearZ, front: 1.0 }
const chassisCenter = { y: (CHASSIS.bottom + CHASSIS.top) / 2, z: (CHASSIS.rear + CHASSIS.front) / 2 }
const chassisHalf = {
  x: CHASSIS.width / 2,
  y: (CHASSIS.top - CHASSIS.bottom) / 2,
  z: (CHASSIS.front - CHASSIS.rear) / 2,
}

const MASS_PROPERTIES = {
  mass: TRUCK.mass,
  // Relative to the collider centre.
  centerOfMass: { x: 0, y: TRUCK.centerOfMass.y - chassisCenter.y, z: TRUCK.centerOfMass.z - chassisCenter.z },
  principalAngularInertia: {
    x: TRUCK.mass * TRUCK.gyration.pitch,
    y: TRUCK.mass * TRUCK.gyration.yaw,
    z: TRUCK.mass * TRUCK.gyration.roll,
  },
  angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
}

const WHEELS = ([1, -1] as const).flatMap((side) =>
  (['front', 'rear'] as const).map((axle) => {
    const size = axle === 'front' ? TRUCK.frontWheel : TRUCK.rearWheel
    return {
      key: `${axle}${side}`,
      axle,
      side,
      size,
      x: side * size.halfTrack,
      z: axle === 'front' ? TRUCK.frontAxleZ : -TRUCK.frontAxleZ,
      tuning: buildWheelTuning(size.radius),
    }
  }),
)

/**
 * Share of the tyre slip corrected at each step. Below 1 the correction lags behind
 * and this short, heavy truck rocks from side to side and creeps when parked.
 */
const SLIP_CORRECTION = 1
/** kg/m³, about 90 kg per front wheel. ecctrl's default makes unloaded wheels spin out of control. */
const WHEEL_DENSITY = 1300
/**
 * ecctrl only applies it to a wheel that is neither driven nor braked, and proportionally to its speed.
 * Front: plays the part of the regenerative braking when the pedal is released.
 * Rear: about 3 % of the load at top speed, a solid tyre on concrete.
 */
const ROLLING_RESISTANCE = { front: 0.007, rear: 0.0003 }
/** Makes up for the grip ecctrl spends on spinning up wheels it believes as heavy as the load they carry. */
const TRACTION_SCALE = 1.5

const forkInBody = new Matrix4()
const truckInWorld = new Matrix4()
const matrix = new Matrix4()
const worldToFork = new Matrix4()
const p = new Vector3()
const q = new Quaternion()
const s = new Vector3()
const euler = new Euler()

/** Places a collider in the truck's frame, at `offset` from the forks. */
function attachToForks(collider: RapierCollider | null, offset: Vector3) {
  if (!collider) return
  p.copy(offset).applyMatrix4(forkInBody)
  collider.setTranslationWrtParent(p)
  collider.setRotationWrtParent(q.setFromRotationMatrix(forkInBody))
}

const BLADE_OFFSETS = [1, -1].map(
  (side) => new Vector3(side * FORKS.halfSpread, -FORKS.thickness / 2, FORKS.length / 2),
)
const BACKREST_OFFSET = new Vector3(0, 0.6, -0.055)

function setPalletSolid({ body }: PalletHandle, solid: boolean) {
  for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(solid ? GROUPS.pallet : GROUPS.none)
}

/** Places the carried load's collider on the truck. `inBody` is the pallet's pose in the truck's frame. */
function placeLoad(collider: RapierCollider | null, inBody: Matrix4, loadHeight: number) {
  collider?.setTranslationWrtParent(p.set(0, loadHeight / 2, 0).applyMatrix4(inBody))
  collider?.setRotationWrtParent(q.setFromRotationMatrix(inBody))
}

/**
 * Category 3 truck. Rapier owns its pose. The mast is animated by a pure model; a lifted
 * pallet becomes part of the truck's rigid body, so its mass and height really affect stability.
 */
export function Truck({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const maxSpeedKmh = useGameStore((g) => g.settings.maxSpeedKmh)
  const acceleration = useGameStore((g) => g.settings.acceleration)
  const tyreDamaged = useGameStore((g) => g.defects.includes('tyre-damaged'))
  const carConfig = useMemo(() => buildCarConfig(maxSpeedKmh, acceleration), [maxSpeedKmh, acceleration])

  const rearWheels = useRef<Record<string, Group | null>>({})
  const blades = useRef<(RapierCollider | null)[]>([])
  const backrest = useRef<RapierCollider>(null)
  const load = useRef<RapierCollider>(null)
  const previousSpeed = useRef(0)

  /** Distance from the carried pallet's lowest corner down to whatever is below it. */
  const supportDistance = (palletInWorld: Matrix4, exclude: TruckRig['vehicle']) => {
    const lead = 0.15
    let distance = Infinity
    for (const x of [-0.36, 0.36]) {
      for (const z of [-0.56, 0.56]) {
        p.set(x, 0, z).applyMatrix4(palletInWorld)
        const ray = new rapier.Ray({ x: p.x, y: p.y + lead, z: p.z }, { x: 0, y: -1, z: 0 })
        const hit = world.castRay(ray, 1, true, undefined, GROUPS.supportProbe, undefined, exclude?.body)
        if (hit) distance = Math.min(distance, hit.timeOfImpact - lead)
      }
    }
    return distance
  }

  const pickUp = (pallet: PalletHandle, inFork: Matrix4) => {
    const { goods } = pallet.config
    const mass = palletTotalMass(pallet.config)
    // Seat the deck exactly on the blades.
    inFork.elements[13] = -PALLET.entryTop
    rigRef.current.carried = { pallet, inFork: inFork.clone(), mass }
    setPalletSolid(pallet, false)
    pallet.body.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true)

    const collider = load.current
    if (collider) {
      const height = PALLET.height + goods.height
      collider.setHalfExtents({ x: PALLET.width / 2, y: height / 2, z: PALLET.length / 2 })
      placeLoad(collider, matrix.multiplyMatrices(forkInBody, inFork), height)
      collider.setMass(mass)
      collider.setCollisionGroups(GROUPS.forks)
    }
    useGameStore.getState().setLastDrop(null)
  }

  const putDown = () => {
    const { carried, vehicle } = rigRef.current
    if (!carried || !vehicle) return
    load.current?.setMass(0)
    load.current?.setCollisionGroups(GROUPS.none)
    vehicle.body.recomputeMassPropertiesFromColliders()
    const { pallet } = carried
    setPalletSolid(pallet, true)
    pallet.body.setBodyType(rapier.RigidBodyType.Dynamic, true)
    pallet.body.setLinvel(vehicle.body.linvel(), true)
    pallet.body.setAngvel(vehicle.body.angvel(), true)
    rigRef.current.carried = null

    const at = pallet.body.translation()
    const [zx, , zz] = DROP_ZONE.position
    const inZone = Math.abs(at.x - zx) < DROP_ZONE.width / 2 && Math.abs(at.z - zz) < DROP_ZONE.length / 2
    useGameStore.getState().setLastDrop(inZone ? 'in-zone' : 'elsewhere')
  }

  useFrame((_, delta) => {
    const r = rigRef.current
    const truck = r.vehicle
    if (!truck?.body) return
    const dt = Math.min(delta, MAX_STEP)
    if (dt <= 0) return
    const game = useGameStore.getState()
    const operational = game.phase === 'driving' && game.keyOn
    const input = operational ? readDriveInput() : IDLE_INPUT

    // Traction, brakes and rear steering
    const speed = truck.currLinVel.dot(truck.bodyZAxis)
    const held = game.parkingBrake || !operational
    truck.setMovement(held ? { forward: false, backward: false, brake: true } : resolveDriveCommand(input, speed))
    r.steerAngle = stepSteering(r.steerAngle, input, speed, dt)
    for (const wheel of WHEELS) {
      const group = rearWheels.current[wheel.key]
      if (group) group.rotation.y = rearWheelAngle(r.steerAngle, wheel.x)
    }

    // Mast
    const loadKg = r.carried?.mass ?? 0
    const raise = input.raise && canLift(r.battery)
    const mastCommand = {
      lift: Number(raise) - Number(input.lower),
      tilt: Number(input.tiltBack) - Number(input.tiltForward),
    }
    r.mast = stepMast(r.mast, mastCommand, loadKg, dt)
    forkMatrix(r.mast, forkInBody)
    blades.current.forEach((blade, i) => attachToForks(blade, BLADE_OFFSETS[i]))
    attachToForks(backrest.current, BACKREST_OFFSET)

    // Load handling
    bodyMatrix(truck.body, truckInWorld)
    let engagement: Engagement = 'away'
    if (r.carried) {
      engagement = 'ready'
      const { inFork, pallet } = r.carried
      matrix.multiplyMatrices(forkInBody, inFork)
      placeLoad(load.current, matrix, PALLET.height + pallet.config.goods.height)
      // Rapier does not do it on its own here, and the load would then weigh nothing.
      truck.body.recomputeMassPropertiesFromColliders()

      const goingDown = r.mast.liftVelocity < 0 || mastCommand.tilt < 0
      matrix.premultiply(truckInWorld)
      if (goingDown && supportDistance(matrix, truck) < CONTACT_GAP) putDown()
    } else {
      worldToFork.multiplyMatrices(truckInWorld, forkInBody).invert()
      for (const pallet of r.pallets.values()) {
        bodyMatrix(pallet.body, matrix).premultiply(worldToFork)
        matrix.decompose(p, q, s)
        const pose: PalletInForkFrame = { x: p.x, y: p.y, z: p.z, yaw: euler.setFromQuaternion(q, 'YXZ').y }
        const state = assessEngagement(pose)
        if (state === 'away') continue
        engagement = state
        const goingUp = r.mast.liftVelocity > 0 || mastCommand.tilt > 0
        if (state === 'ready' && goingUp && deckGap(pose) < CONTACT_GAP) pickUp(pallet, matrix)
        break
      }
    }

    // Battery
    const accelerationNow = (speed - previousSpeed.current) / dt
    previousSpeed.current = speed
    if (operational) {
      const use = { speed, acceleration: accelerationNow, liftVelocity: r.mast.liftVelocity, loadKg }
      r.battery = drainBattery(r.battery, use, dt)
    }

    publishTelemetry({
      speedKmh: Math.round(msToKmh(speed) * 10) / 10 || 0,
      forkHeightCm: Math.round(forkHeight(r.mast.lift) * 100),
      tiltDeg: Math.round((r.mast.tilt * 1800) / Math.PI) / 10 || 0,
      steerDeg: Math.round((r.steerAngle * 180) / Math.PI) || 0,
      loadKg: r.carried?.mass ?? 0,
      batteryPercent: game.defects.includes('battery-low') ? 14 : Math.round(r.battery * 100),
      engagement,
    })
  })

  // Runs between the physics step and the mesh update, so the load never lags behind the forks.
  useAfterPhysicsStep(() => {
    const { carried, vehicle, mast } = rigRef.current
    if (!carried || !vehicle?.body) return
    matrix
      .multiplyMatrices(bodyMatrix(vehicle.body, truckInWorld), forkMatrix(mast, forkInBody))
      .multiply(carried.inFork)
      .decompose(p, q, s)
    carried.pallet.body.setTranslation(p, true)
    carried.pallet.body.setRotation(q, true)
  })

  return (
    <EcctrlVehicle
      ref={(handle) => void (rigRef.current.vehicle = handle)}
      carConfig={carConfig}
      position={START_POSITION}
      canSleep={false}
    >
      <CuboidCollider
        args={[chassisHalf.x, chassisHalf.y, chassisHalf.z]}
        position={[0, chassisCenter.y, chassisCenter.z]}
        massProperties={MASS_PROPERTIES}
        friction={0.3}
        collisionGroups={GROUPS.truck}
      />
      {/* Overhead guard and mast */}
      <CuboidCollider args={[0.5, 0.58, 0.65]} position={[0, 1.63, -0.2]} density={0} collisionGroups={GROUPS.truck} />
      <CuboidCollider
        args={[0.36, MAST.loweredHeight / 2 - 0.1, 0.08]}
        position={[0, MAST.loweredHeight / 2 + 0.05, 1.1]}
        density={0}
        collisionGroups={GROUPS.truck}
      />
      {BLADE_OFFSETS.map((offset, i) => (
        <CuboidCollider
          key={offset.x}
          ref={(c) => void (blades.current[i] = c)}
          args={[FORKS.width / 2, FORKS.thickness / 2, FORKS.length / 2]}
          density={0}
          friction={0.2}
          collisionGroups={GROUPS.forks}
        />
      ))}
      <CuboidCollider
        ref={backrest}
        args={[0.5, 0.6, 0.015]}
        density={0}
        friction={0.2}
        collisionGroups={GROUPS.forks}
      />
      <CuboidCollider
        ref={load}
        args={[0.4, 0.5, 0.6]}
        density={0}
        collisionGroups={GROUPS.none}
      />

      <TruckModel rigRef={rigRef} />

      {WHEELS.map(({ key, axle, side, size, x, z, tuning }) => (
        <ShapeCastWheel
          key={key}
          name={key}
          ref={(g) => {
            if (axle === 'rear') rearWheels.current[key] = g
          }}
          position={[x, tuning.mountY, z]}
          driveWheel={axle === 'front'}
          brakeWheel
          rayShapeR={size.radius}
          rayShapeH={size.width / 2}
          rayLength={TRUCK.suspension.travel}
          springK={tuning.springK}
          dampingC={tuning.dampingC}
          maxBrakeTorque={tuning.maxBrakeTorque}
          tireGripFactor={1.1}
          minLatRelaxCoeff={SLIP_CORRECTION}
          minLngRelaxCoeff={SLIP_CORRECTION}
          rollingResistanceCoef={ROLLING_RESISTANCE[axle]}
          lngFrictionEllipseScale={TRACTION_SCALE}
          wheelModelDensity={WHEEL_DENSITY}
          wheelModelRadius={size.radius}
          wheelModelLerpPosRate={40}
        >
          <WheelModel axle={axle} side={side} damaged={tyreDamaged && key === 'front1'} />
        </ShapeCastWheel>
      ))}
    </EcctrlVehicle>
  )
}

/** Values are rounded upstream, so the HUD only re-renders when something visible changes. */
function publishTelemetry(next: Telemetry) {
  const { telemetry, publish } = useGameStore.getState()
  const keys = Object.keys(next) as (keyof Telemetry)[]
  if (keys.some((key) => telemetry[key] !== next[key])) publish(next)
}
