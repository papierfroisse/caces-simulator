import { useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, useAfterPhysicsStep, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { EcctrlVehicle, ShapeCastWheel } from 'ecctrl/vehicle'
import { Euler, Matrix4, Quaternion, Vector3, type Group } from 'three'
import { useGameStore, type Telemetry } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { MAX_STEP } from '../engine/clock'
import { playKnock } from '../engine/sounds'
import { IDLE_INPUT, readDriveInput } from '../input/keyboard'
import type { PalletUnit } from '../world/LoadSystem'
import { DROP_ZONE, PALLET, palletTotalMass } from '../world/palletSpec'
import { aboveSlot, slotPose, storedLevel, TARGET_SLOT } from '../world/rackSpec'
import { canLift, drainBattery } from './batteryModel'
import { buildCarConfig, buildWheelTuning, msToKmh, rearWheelAngle, resolveDriveCommand, stepSteering } from './driveModel'
import { assessEngagement, type Engagement, type PalletInForkFrame } from './engagement'
import { flatten, LEVEL_TOLERANCE, loadHeight, LoadProbe, restingOnForks, slope } from './carry'
import { axleAngle, overCapacity, transferWeight } from './forkLoad'
import { forkHeight, stepMast, stopAtLevel, type MastState } from './mastModel'
import { TruckModel, WheelModel } from './model/TruckModel'
import { bodyMatrix, forkMatrix, type TruckRig } from './truckRig'
import { FORKS, MAST, TRUCK } from './truckSpec'

const START_POSITION: [number, number, number] = [0, 0, -8]
/** Slow mode for the last metre before a rack. */
const CREEP = { speedKmh: 3, acceleration: 0.8 }
/** Margin kept above whatever stops the blades on their way down. */
const BLADE_CLEARANCE = 0.004
/** m per step given back by the lift cylinders when the blades are pushed up */
const YIELD = 0.002
/** Relieved of a load, the truck rises on its tyres: the forks go down by this much so as not to stay wedged under the pallet. */
const RELEASE_DROP = 0.03
/** Free height kept under the deck of a pallet the empty forks are in, so that they can come out, m */
const DECK_PLAY = 0.012
/** Largest correction of the mast in one step, m */
const MAX_YIELD = 0.02
/** Body's up axis below this: the truck is lying on its side. */
const TIPPED_UP = 0.7

const CHASSIS = { width: 1.1, bottom: 0.16, top: 1.03, rear: TRUCK.rearZ, front: 1.0 }
const chassisCenter = { y: (CHASSIS.bottom + CHASSIS.top) / 2, z: (CHASSIS.rear + CHASSIS.front) / 2 }
const chassisHalf = {
  x: CHASSIS.width / 2,
  y: (CHASSIS.top - CHASSIS.bottom) / 2,
  z: (CHASSIS.front - CHASSIS.rear) / 2,
}

/** Centre of the moving part of the mast, from the fork heel. It weighs on the backrest's collider. */
const BACKREST_OFFSET = new Vector3(0, 0.6, -0.055)
const CHASSIS_MASS = TRUCK.mass - MAST.movingMass
/** What is left for the chassis, so that the whole truck balances where the data sheet says with the mast down. */
const chassisBalance = (whole: number, moving: number) => (TRUCK.mass * whole - MAST.movingMass * moving) / CHASSIS_MASS

const MASS_PROPERTIES = {
  mass: CHASSIS_MASS,
  // Relative to the collider centre.
  centerOfMass: {
    x: 0,
    y: chassisBalance(TRUCK.centerOfMass.y, FORKS.loweredTop + BACKREST_OFFSET.y) - chassisCenter.y,
    z: chassisBalance(TRUCK.centerOfMass.z, FORKS.faceZ + BACKREST_OFFSET.z) - chassisCenter.z,
  },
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

/** m, the cargo collider is smaller than the load, which may touch what it stands between */
const CARGO_MARGIN = 0.012

const forkInBody = new Matrix4()
const forkAt = new Matrix4()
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
/**
 * Category 3 truck. Rapier owns its pose, a pure model animates the mast.
 *
 * A pallet lifted with the forks fully in becomes one with them until it is set down on something that
 * carries all of it. Meanwhile the truck's own cargo collider has its size and its weight: the load
 * stops the truck against a rack, slows it down and can tip it over.
 */
export function Truck({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const maxSpeedKmh = useGameStore((g) => g.settings.maxSpeedKmh)
  const acceleration = useGameStore((g) => g.settings.acceleration)
  const tyreDamaged = useGameStore((g) => g.defects.includes('tyre-damaged'))
  const creep = useGameStore((g) => g.creep)
  const carConfig = useMemo(
    () => (creep ? buildCarConfig(CREEP.speedKmh, CREEP.acceleration) : buildCarConfig(maxSpeedKmh, acceleration)),
    [creep, maxSpeedKmh, acceleration],
  )

  const [run] = useState(() => useGameStore.getState().run)

  const rearWheels = useRef<Record<string, Group | null>>({})
  const blades = useRef<(RapierCollider | null)[]>([])
  const backrest = useRef<RapierCollider>(null)
  const cargo = useRef<RapierCollider>(null)
  const probe = useMemo(() => new LoadProbe(rapier, world), [rapier, world])
  /** Carried pallet in the fork frame */
  const seat = useRef(new Matrix4())
  const engaged = useRef<{ unit: PalletUnit | null; state: Engagement }>({ unit: null, state: 'away' })
  const previousSpeed = useRef(0)
  /** The forks have just stopped level: the tilt lever must be released first. */
  const tiltHeld = useRef(false)

  /** Same as a blade, a hair thinner so that what merely touches its sides does not count. */
  const bladeShape = useMemo(
    () => new rapier.Cuboid(FORKS.width / 2 - 0.003, FORKS.thickness / 2 - 0.001, FORKS.length / 2 - 0.003),
    [rapier],
  )

  /** Free height below (or above) the blades, for the current position of the mast. */
  const bladeClearance = (up: boolean) => {
    const reach = 0.3
    let free = reach
    matrix.multiplyMatrices(truckInWorld, forkInBody)
    q.setFromRotationMatrix(matrix)
    for (const offset of BLADE_OFFSETS) {
      p.copy(offset).applyMatrix4(matrix)
      const hit = world.castShape(p, q, { x: 0, y: up ? 1 : -1, z: 0 }, bladeShape, 0, reach, false, undefined, GROUPS.probeSolid)
      if (hit) free = Math.min(free, hit.time_of_impact)
    }
    return free
  }

  /** Where the carried pallet is, or would be with the mast in that state. */
  const cargoPose = (mast: MastState, out: Matrix4) => out.copy(truckInWorld).multiply(forkMatrix(mast, forkAt)).multiply(seat.current)

  const pickUp = (unit: PalletUnit) => {
    const r = rigRef.current
    forkMatrix(r.mast, forkInBody)
    restingOnForks(poseOnForks(unit), seat.current)
    const height = loadHeight(unit.config)
    cargo.current?.setHalfExtents({ x: PALLET.width / 2 - CARGO_MARGIN, y: height / 2 - CARGO_MARGIN, z: PALLET.length / 2 - CARGO_MARGIN })
    cargo.current?.setCollisionGroups(GROUPS.forks)
    r.carried = unit
    r.loads?.pickUp(unit)
    useGameStore.getState().setNotice(null)
  }

  /** Lets go of the pallet if it would stay there, otherwise says why not. */
  const setDown = (unit: PalletUnit, mast: MastState): boolean => {
    const r = rigRef.current
    const { setNotice } = useGameStore.getState()
    cargoPose(mast, matrix)
    if (slope(matrix) > LEVEL_TOLERANCE) return setNotice('not-level'), false
    flatten(matrix)
    if (!probe.isSupported(matrix)) return setNotice('unsupported'), false
    p.setFromMatrixPosition(matrix)
    const { x, z } = p
    const y = p.y - probe.below(matrix)
    r.loads?.setDown(unit, matrix, y)
    playKnock('wood', 0.35)
    r.carried = null
    cargo.current?.setCollisionGroups(GROUPS.none)

    const [zx, , zz] = DROP_ZONE.position
    const [tx, ty, tz] = slotPose(TARGET_SLOT.rack, TARGET_SLOT.bay, TARGET_SLOT.level, TARGET_SLOT.place).position
    const inZone = y < 0.05 && Math.abs(x - zx) < DROP_ZONE.width / 2 && Math.abs(z - zz) < DROP_ZONE.length / 2
    const onTarget = Math.abs(x - tx) < 0.2 && Math.abs(y - ty) < 0.06 && Math.abs(z - tz) < 0.15
    setNotice(onTarget ? 'target' : inZone ? 'in-zone' : storedLevel(x, y, z) ? 'stored' : 'elsewhere')
    return true
  }

  /** The load stops on what is under or above it, and is set down when the driver keeps lowering. */
  const limitLoadedMast = (unit: PalletUnit, from: MastState, to: MastState, lowering: boolean): MastState => {
    if (to.lift > from.lift) {
      const room = probe.above(cargoPose(from, matrix), loadHeight(unit.config)) - BLADE_CLEARANCE
      if (room < to.lift - from.lift) return { ...to, lift: from.lift, liftVelocity: 0 }
    }
    const sunk = BLADE_CLEARANCE - probe.below(cargoPose(to, matrix))
    if (sunk <= 0) return to
    // Cylinders only push up: whatever presses on the load from below makes the forks give way.
    const resting = { ...to, lift: to.lift + Math.min(sunk, MAX_YIELD), liftVelocity: 0 }
    if (!lowering || !setDown(unit, resting)) return resting
    return { ...resting, lift: Math.max(0, resting.lift - RELEASE_DROP) }
  }

  /** Empty blades stop against a beam or a pallet, unless they are far enough in to lift it. */
  const limitEmptyMast = (from: MastState, to: MastState): MastState => {
    const down = to.lift < from.lift
    const tipDown = to.tilt < from.tilt
    if (to.lift > from.lift) {
      const room = bladeClearance(true) - BLADE_CLEARANCE
      if (room > to.lift - from.lift) return to
      const { unit, state } = engaged.current
      const store = useGameStore.getState()
      if (unit && state === 'ready') {
        if (overCapacity(palletTotalMass(unit.config))) store.setNotice('too-heavy')
        else if (Math.abs(from.tilt) > LEVEL_TOLERANCE) store.setNotice('not-level')
        else pickUp(unit)
      }
      return { ...to, lift: from.lift, liftVelocity: 0 }
    }
    if (!down && !tipDown) {
      // Blades resting on a beam, or rubbing under a deck, move away from it.
      if (bladeClearance(false) < BLADE_CLEARANCE / 4) return { ...to, lift: to.lift + YIELD }
      const rubbing = engaged.current.state !== 'away' && bladeClearance(true) < DECK_PLAY
      return rubbing ? { ...to, lift: Math.max(0, to.lift - YIELD) } : to
    }
    const room = Math.max(0, bladeClearance(false) - BLADE_CLEARANCE)
    const result = { ...to }
    if (down && from.lift - to.lift > room) Object.assign(result, { lift: from.lift - room, liftVelocity: 0 })
    if (tipDown && (from.tilt - to.tilt) * (FORKS.length + 0.3) > room) result.tilt = from.tilt
    return result
  }

  /** The truck weighs what it carries, where it carries it. */
  const weigh = (body: RapierRigidBody, dt: number) => {
    const r = rigRef.current
    const { carried } = r
    const before = r.loadKg
    r.loadKg = transferWeight(before, carried ? palletTotalMass(carried.config) : 0, dt)
    const collider = cargo.current
    if (!collider) return
    if (carried) {
      matrix.multiplyMatrices(forkInBody, seat.current).decompose(p, q, s)
      collider.setRotationWrtParent(q)
      collider.setTranslationWrtParent(p.set(0, loadHeight(carried.config) / 2, 0).applyMatrix4(matrix))
    } else if (before === 0) return
    collider.setMass(r.loadKg)
    // Rapier does not do it on its own here, and the load would then weigh nothing.
    body.recomputeMassPropertiesFromColliders()
  }

  /** Pose of a pallet seen from the forks. */
  const poseOnForks = ({ body }: PalletUnit): PalletInForkFrame => {
    worldToFork.multiplyMatrices(truckInWorld, forkInBody).invert()
    bodyMatrix(body, matrix).premultiply(worldToFork).decompose(p, q, s)
    return { x: p.x, y: p.y, z: p.z, yaw: euler.setFromQuaternion(q, 'YXZ').y }
  }

  /** Finds the pallet the forks are in, if any. */
  const findEngaged = () => {
    const found = engaged.current
    found.unit = null
    found.state = 'away'
    for (const unit of rigRef.current.loads?.units ?? []) {
      const pose = poseOnForks(unit)
      if (Math.abs(pose.x) > 1 || Math.abs(pose.z) > 3) continue
      const state = assessEngagement(pose)
      if (state === 'away') continue
      found.unit = unit
      found.state = state
      return
    }
  }

  useFrame((_, delta) => {
    const r = rigRef.current
    const truck = r.vehicle
    if (!truck?.body) return
    const dt = Math.min(delta, MAX_STEP)
    if (dt <= 0) return
    const game = useGameStore.getState()
    // Restarting: this scene is about to go, and its physics world already has.
    if (game.run !== run) return
    const operational = game.phase === 'driving' && game.keyOn
    const input = operational ? readDriveInput() : IDLE_INPUT

    // Traction, brakes and rear steering
    const speed = truck.currLinVel.dot(truck.bodyZAxis)
    const held = game.parkingBrake || !operational
    truck.setMovement(held ? { forward: false, backward: false, brake: true } : resolveDriveCommand(input, speed))
    r.steerAngle = stepSteering(r.steerAngle, input, speed, dt, game.creep)
    const roll = axleAngle(Math.asin(Math.min(1, Math.max(-1, truck.bodyXAxis.y))))
    for (const wheel of WHEELS) {
      const group = rearWheels.current[wheel.key]
      if (!group) continue
      group.rotation.y = rearWheelAngle(r.steerAngle, wheel.x)
      group.position.y = wheel.tuning.mountY + wheel.x * Math.tan(roll)
    }

    bodyMatrix(truck.body, truckInWorld)

    // Mast
    const { loadKg } = r
    const raise = input.raise && canLift(r.battery)
    const mastCommand = {
      lift: Number(raise) - Number(input.lower),
      tilt: Number(input.tiltBack) - Number(input.tiltForward),
    }
    if (mastCommand.tilt === 0) tiltHeld.current = false
    if (tiltHeld.current) mastCommand.tilt = 0
    forkMatrix(r.mast, forkInBody)
    const levelled = stopAtLevel(r.mast, stepMast(r.mast, mastCommand, loadKg, dt))
    if (levelled.stopped) tiltHeld.current = true
    if (!r.carried) findEngaged()
    const next = levelled.mast
    r.mast = r.carried ? limitLoadedMast(r.carried, r.mast, next, input.lower) : limitEmptyMast(r.mast, next)
    forkMatrix(r.mast, forkInBody)
    blades.current.forEach((blade, i) => attachToForks(blade, BLADE_OFFSETS[i]))
    attachToForks(backrest.current, BACKREST_OFFSET)
    weigh(truck.body, dt)

    if (!game.tipped && truckInWorld.elements[5] < TIPPED_UP) game.reportTipOver()

    // Battery
    const accelerationNow = (speed - previousSpeed.current) / dt
    previousSpeed.current = speed
    if (operational) {
      const use = { speed, acceleration: accelerationNow, liftVelocity: r.mast.liftVelocity, loadKg }
      r.battery = drainBattery(r.battery, use, dt)
    }

    const at = r.carried?.body.translation()
    publishTelemetry({
      speedKmh: Math.round(msToKmh(speed) * 10) / 10 || 0,
      forkHeightCm: Math.round(forkHeight(r.mast.lift) * 100),
      tiltDeg: Math.round((r.mast.tilt * 1800) / Math.PI) / 10 || 0,
      steerDeg: Math.round((r.steerAngle * 180) / Math.PI) || 0,
      loadKg: Math.round(loadKg / 5) * 5,
      batteryPercent: game.defects.includes('battery-low') ? 14 : Math.round(r.battery * 100),
      engagement: r.carried ? 'ready' : engaged.current.state,
      aboveSlot: at !== undefined && aboveSlot(at.x, at.y, at.z),
    })
  })

  // The load is drawn exactly where the step has just put the forks.
  useAfterPhysicsStep(() => {
    const { vehicle, carried, loads, mast } = rigRef.current
    if (!vehicle?.body || !carried) return
    bodyMatrix(vehicle.body, truckInWorld)
    loads?.follow(carried, cargoPose(mast, matrix))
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
          collisionGroups={GROUPS.forks}
        />
      ))}
      <CuboidCollider
        ref={backrest}
        args={[0.5, 0.6, 0.015]}
        mass={MAST.movingMass}
        collisionGroups={GROUPS.forks}
      />
      <CuboidCollider
        ref={cargo}
        args={[0.4, 0.5, 0.6]}
        density={0}
        friction={0.1}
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
