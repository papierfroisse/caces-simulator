import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useAfterPhysicsStep, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { EcctrlVehicle, ShapeCastWheel } from 'ecctrl/vehicle'
import { Euler, Matrix4, Quaternion, Vector3, type Group } from 'three'
import { useGameStore, type Telemetry } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { MAX_STEP } from '../engine/clock'
import { playScanBeep, stopTruckAudio, updateTruckAudio } from '../engine/truckAudio'
import { IDLE_INPUT, readDriveInput } from '../input/keyboard'
import { evaluateMissionDrop } from '../wms/missions'
import type { PalletUnit } from '../world/LoadSystem'
import { START } from '../world/layout'
import { DROP_ZONE } from '../world/palletSpec'
import { aboveSlot, slotPose, storedLevel, TARGET_SLOT } from '../world/rackSpec'
import { canLift, drainBattery } from './batteryModel'
import { buildCarConfig, buildWheelTuning, msToKmh, rearWheelAngle, resolveDriveCommand, stepSteering } from './driveModel'
import { assessEngagement, type Engagement, type PalletInForkFrame } from './engagement'
import { axleAngle, overCapacity, pushReaction, weighLoad } from './forkLoad'
import { forkHeight, stepMast, stopAtLevel, type MastState } from './mastModel'
import { TruckModel, WheelModel } from './model/TruckModel'
import { bodyMatrix, forkMatrix, type TruckRig } from './truckRig'
import { FORKS, MAST, TRUCK } from './truckSpec'

const GRAVITY = 9.81
/** Slow mode for the last metre before a rack. */
const CREEP = { speedKmh: 3, acceleration: 0.8 }
/** Margin kept above whatever stops the blades on their way down. */
const BLADE_CLEARANCE = 0.004
/** m per step given back by the lift cylinders when the blades are pushed up */
const YIELD = 0.002
/** s without any load on the forks before saying where the pallet ended up */
const DROP_DELAY = 0.4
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
/** Averaged with the wood's by Rapier: 0.4, worn steel under a pallet. */
const FORK_FRICTION = 0.2

/** Vertical part of the fork arms: what a pallet pushed to the heel leans on. */
const SHANK = { height: 0.46, depth: 0.04 }
const SHANK_OFFSETS = [1, -1].map((side) => new Vector3(side * FORKS.halfSpread, SHANK.height / 2, -SHANK.depth / 2))
/**
 * Half width over which the backrest pushes loads, m. The real one is as wide as the gap between two stored
 * pallets: going in a few centimetres too far would shove both neighbours off the rack.
 */
const BACKREST_REACH = 0.4

/** What the loads did to the forks during the last physics step. */
interface ForkContacts {
  /** N·s */
  weight: number
  push: Vector3
  /** Weighted sum of the contact points, world */
  centre: Vector3
  unit: PalletUnit | null
}

const isLevel = ({ body }: PalletUnit) => {
  const { x, z } = body.rotation()
  return 1 - 2 * (x * x + z * z) > 0.99
}

/**
 * Category 3 truck. Rapier owns its pose, a pure model animates the mast.
 *
 * Loads are never attached: they sit on a kinematic copy of the forks, held by friction and gravity.
 * A kinematic body feels nothing, so the weight measured at the contacts is given back to the truck
 * as ballast at the same place, and pushes as an opposite impulse.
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
  const [start] = useState(() => START[useGameStore.getState().place])

  useEffect(() => () => stopTruckAudio(), [])

  const rearWheels = useRef<Record<string, Group | null>>({})
  const blades = useRef<(RapierCollider | null)[]>([])
  const backrest = useRef<RapierCollider>(null)
  const ballast = useRef<RapierCollider>(null)
  const surface = useRef<RapierRigidBody>(null)
  const previousSpeed = useRef(0)
  const contacts = useRef<ForkContacts>({ weight: 0, push: new Vector3(), centre: new Vector3(), unit: null })
  const overloaded = useRef(false)
  /** The forks have just stopped level: the tilt lever must be released first. */
  const tiltHeld = useRef(false)
  const lastLoad = useRef<{ unit: PalletUnit | null; emptyFor: number }>({ unit: null, emptyFor: 0 })

  /** Same as a blade, a hair thinner so that what merely touches its sides does not count. */
  const bladeShape = useMemo(
    () => new rapier.Cuboid(FORKS.width / 2 - 0.003, FORKS.thickness / 2 - 0.001, FORKS.length / 2 - 0.003),
    [rapier],
  )

  /** Free height below (or above) the blades, for the current position of the mast. */
  const bladeClearance = (up: boolean, groups: number) => {
    const reach = 0.3
    let free = reach
    matrix.multiplyMatrices(truckInWorld, forkInBody)
    q.setFromRotationMatrix(matrix)
    for (const offset of BLADE_OFFSETS) {
      p.copy(offset).applyMatrix4(matrix)
      const hit = world.castShape(p, q, { x: 0, y: up ? 1 : -1, z: 0 }, bladeShape, 0, reach, false, undefined, groups)
      if (hit) free = Math.min(free, hit.time_of_impact)
    }
    return free
  }

  /** Blades resting on a beam or on another load stop there: the oil flows, the forks do not go through. */
  const limitMast = (from: MastState, to: MastState): MastState => {
    const down = to.lift < from.lift
    const tipDown = to.tilt < from.tilt
    const up = to.lift > from.lift
    if (up) {
      const room = bladeClearance(true, GROUPS.probeStructure) - BLADE_CLEARANCE
      return room > to.lift - from.lift ? to : { ...to, lift: from.lift, liftVelocity: 0 }
    }
    // Lift cylinders only push up: when the truck settles onto a beam, the forks give way.
    if (!down && !tipDown) {
      const pressed = bladeClearance(false, GROUPS.probeStructure) < BLADE_CLEARANCE / 4
      return pressed ? { ...to, lift: to.lift + YIELD } : to
    }
    const room = Math.max(0, bladeClearance(false, GROUPS.probeBelow) - BLADE_CLEARANCE)
    const result = { ...to }
    if (down && from.lift - to.lift > room) Object.assign(result, { lift: from.lift - room, liftVelocity: 0 })
    if (tipDown && (from.tilt - to.tilt) * (FORKS.length + 0.3) > room) result.tilt = from.tilt
    return result
  }

  /** Gives the truck what the kinematic forks felt in its place. */
  const transferLoad = (body: RapierRigidBody, dt: number) => {
    const r = rigRef.current
    const { weight, push, centre, unit } = contacts.current
    const whole = unit?.goods ? unit.body.mass() : null
    r.loadKg = weighLoad(r.loadKg, weight / (GRAVITY * dt), whole, dt)
    overloaded.current = overCapacity(r.loadKg)

    const collider = ballast.current
    if (collider) {
      if (weight > 0) {
        if (unit?.goods) p.copy(unit.body.worldCom() as Vector3)
        else p.copy(centre).divideScalar(weight).setY(centre.y / weight + 0.3)
        collider.setTranslationWrtParent(p.applyMatrix4(matrix.copy(truckInWorld).invert()))
      }
      collider.setMass(r.loadKg)
      // Rapier does not do it on its own here, and the load would then weigh nothing.
      body.recomputeMassPropertiesFromColliders()
    }

    push.y = 0
    const strength = push.length()
    if (strength < 1) return
    push.divideScalar(strength)
    const momentum = body.mass() * p.copy(body.linvel() as Vector3).dot(push)
    const back = pushReaction(strength, r.loadKg, momentum, dt)
    if (back > 0) body.applyImpulse(push.multiplyScalar(-back), true)
  }

  /** Once the forks are free, says where the load they carried has ended up. */
  const reportDrop = (dt: number) => {
    const r = rigRef.current
    const last = lastLoad.current
    if (r.loadKg > 50) {
      if (contacts.current.unit) last.unit = contacts.current.unit
      last.emptyFor = 0
      return
    }
    if (!last.unit) return
    last.emptyFor += dt
    if (last.emptyFor < DROP_DELAY) return
    const { unit } = last
    last.unit = null
    const state = useGameStore.getState()
    const intact = Boolean(unit.goods && unit.sound && isLevel(unit))
    const { x, y, z } = unit.body.translation()
    if (state.place === 'warehouse' && state.mission && state.mission.palletId === unit.config.id) {
      const outcome = evaluateMissionDrop(state.mission, unit.config.id, [x, y, z], intact)
      if (outcome === 'completed') {
        playScanBeep(true)
        state.completeMission()
        return
      }
      if (outcome === 'wrong-place') {
        state.setNotice('mission-wrong')
        return
      }
      return
    }
    if (!intact) return
    const [zx, , zz] = DROP_ZONE.position
    const [tx, ty, tz] = slotPose(TARGET_SLOT.rack, TARGET_SLOT.bay, TARGET_SLOT.level, TARGET_SLOT.place).position
    const inZone = y < 0.05 && Math.abs(x - zx) < DROP_ZONE.width / 2 && Math.abs(z - zz) < DROP_ZONE.length / 2
    const onTarget = Math.abs(x - tx) < 0.2 && Math.abs(y - ty) < 0.06 && Math.abs(z - tz) < 0.15
    state.setNotice(onTarget ? 'target' : inZone ? 'in-zone' : storedLevel(x, y, z) ? 'stored' : 'elsewhere')
  }

  /** Aims the kinematic forks at where the truck will be after the coming step. */
  const moveSurface = (body: RapierRigidBody, dt: number) => {
    const forks = surface.current
    if (!forks) return
    const v = body.linvel()
    const w = body.angvel()
    const com = body.worldCom()
    const at = body.translation()
    const [rx, ry, rz] = [at.x - com.x, at.y - com.y, at.z - com.z]
    const turn = new Quaternion(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 1).normalize()
    p.set(rx, ry, rz).applyQuaternion(turn)
    p.x += com.x + v.x * dt
    p.y += com.y + (v.y - GRAVITY * dt) * dt
    p.z += com.z + v.z * dt
    q.copy(body.rotation() as Quaternion).premultiply(turn)
    matrix.compose(p, q, s.set(1, 1, 1)).multiply(forkInBody).decompose(p, q, s)
    forks.setNextKinematicTranslation(p)
    forks.setNextKinematicRotation(q)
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
    transferLoad(truck.body, dt)

    // Mast
    const { loadKg } = r
    const raise = input.raise && canLift(r.battery) && !overloaded.current
    const mastCommand = {
      lift: Number(raise) - Number(input.lower),
      tilt: Number(input.tiltBack) - Number(input.tiltForward),
    }
    if (mastCommand.tilt === 0) tiltHeld.current = false
    if (tiltHeld.current) mastCommand.tilt = 0
    forkMatrix(r.mast, forkInBody)
    const levelled = stopAtLevel(r.mast, stepMast(r.mast, mastCommand, loadKg, dt))
    if (levelled.stopped) tiltHeld.current = true
    r.mast = limitMast(r.mast, levelled.mast)
    forkMatrix(r.mast, forkInBody)
    blades.current.forEach((blade, i) => attachToForks(blade, BLADE_OFFSETS[i]))
    attachToForks(backrest.current, BACKREST_OFFSET)
    moveSurface(truck.body, dt)
    if (contacts.current.unit && (r.mast.liftVelocity !== 0 || mastCommand.tilt !== 0)) contacts.current.unit.body.wakeUp()

    // Where the forks stand relative to the nearest pallet
    let engagement: Engagement = 'away'
    worldToFork.multiplyMatrices(truckInWorld, forkInBody).invert()
    for (const { body, sound } of r.loads?.units ?? []) {
      if (!sound) continue
      bodyMatrix(body, matrix).premultiply(worldToFork).decompose(p, q, s)
      if (Math.abs(p.x) > 1 || Math.abs(p.z) > 3) continue
      const pose: PalletInForkFrame = { x: p.x, y: p.y, z: p.z, yaw: euler.setFromQuaternion(q, 'YXZ').y }
      const state = assessEngagement(pose)
      if (state === 'away') continue
      engagement = state
      break
    }
    reportDrop(dt)
    // WMS pickup scan when lifting the target pallet
    if (
      game.place === 'warehouse' &&
      game.mission?.status === 'pickup' &&
      r.loadKg > 50 &&
      contacts.current.unit?.config.id === game.mission.palletId
    ) {
      playScanBeep(false)
      game.markMissionPicked()
    }
    if (!game.tipped && truckInWorld.elements[5] < TIPPED_UP) game.reportTipOver()

    // Audio feedback (electric drive, hydraulic lift pump, reverse beeper)
    updateTruckAudio({
      active: operational && !game.tipped,
      speedMs: speed,
      liftVelocity: r.mast.liftVelocity,
      loadKg,
    })

    // Battery
    const accelerationNow = (speed - previousSpeed.current) / dt
    previousSpeed.current = speed
    if (operational) {
      const use = { speed, acceleration: accelerationNow, liftVelocity: r.mast.liftVelocity, loadKg }
      r.battery = drainBattery(r.battery, use, dt)
    }

    const carried = contacts.current.unit?.body.translation() ?? null
    const truckPos = truck.body.translation()
    const truckYaw = Math.atan2(truck.bodyZAxis.x, truck.bodyZAxis.z)
    publishTelemetry({
      speedKmh: Math.round(msToKmh(speed) * 10) / 10 || 0,
      forkHeightCm: Math.round(forkHeight(r.mast.lift) * 100),
      tiltDeg: Math.round((r.mast.tilt * 1800) / Math.PI) / 10 || 0,
      steerDeg: Math.round((r.steerAngle * 180) / Math.PI) || 0,
      loadKg: Math.round(loadKg / 5) * 5,
      batteryPercent: game.defects.includes('battery-low') ? 14 : Math.round(r.battery * 100),
      engagement,
      aboveSlot: loadKg > 0 && carried !== null && aboveSlot(carried.x, carried.y, carried.z),
      truckX: Math.round(truckPos.x * 2) / 2,
      truckZ: Math.round(truckPos.z * 2) / 2,
      truckYaw: Math.round(truckYaw * 20) / 20,
    })
  })

  // Reads what the step just did to the forks.
  useAfterPhysicsStep(() => {
    const forks = surface.current
    const found = contacts.current
    found.weight = 0
    found.unit = null
    found.push.set(0, 0, 0)
    found.centre.set(0, 0, 0)
    if (!forks) return
    const units = rigRef.current.loads?.units ?? []
    let heaviest = 0
    for (let i = 0; i < forks.numColliders(); i++) {
      const fork = forks.collider(i)
      world.contactPairsWith(fork, (other) => {
        let carried = 0
        world.contactPair(fork, other, (manifold, flipped) => {
          const normal = manifold.normal()
          const sign = flipped ? -1 : 1
          for (let c = 0; c < manifold.numContacts(); c++) {
            const impulse = manifold.contactImpulse(c)
            if (impulse <= 0) continue
            found.push.x += sign * normal.x * impulse
            found.push.z += sign * normal.z * impulse
            const lift = sign * normal.y * impulse
            if (lift <= 0 || c >= manifold.numSolverContacts()) continue
            found.weight += lift
            carried += lift
            found.centre.addScaledVector(manifold.solverContactPoint(c) as Vector3, lift)
          }
        })
        if (carried <= heaviest) return
        heaviest = carried
        found.unit = units.find((u) => u.body.handle === other.parent()?.handle) ?? null
      })
    }
  })

  return (
    <>
    <EcctrlVehicle
      ref={(handle) => void (rigRef.current.vehicle = handle)}
      carConfig={carConfig}
      position={start}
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
        ref={ballast}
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
      <RigidBody ref={surface} type="kinematicPosition" colliders={false} position={[start[0], FORKS.loweredTop, start[2] + FORKS.faceZ]}>
        {BLADE_OFFSETS.map((offset) => (
          <CuboidCollider
            key={offset.x}
            args={[FORKS.width / 2, FORKS.thickness / 2, FORKS.length / 2]}
            position={offset}
            friction={FORK_FRICTION}
            collisionGroups={GROUPS.forkSurface}
          />
        ))}
        {SHANK_OFFSETS.map((offset) => (
          <CuboidCollider
            key={offset.x}
            args={[FORKS.width / 2, SHANK.height / 2, SHANK.depth / 2]}
            position={offset}
            friction={FORK_FRICTION}
            collisionGroups={GROUPS.forkSurface}
          />
        ))}
        <CuboidCollider args={[BACKREST_REACH, 0.6, 0.015]} position={BACKREST_OFFSET} friction={FORK_FRICTION} collisionGroups={GROUPS.forkSurface} />
      </RigidBody>
    </>
  )
}

/** Values are rounded upstream, so the HUD only re-renders when something visible changes. */
function publishTelemetry(next: Telemetry) {
  const { telemetry, publish } = useGameStore.getState()
  const keys = Object.keys(next) as (keyof Telemetry)[]
  if (keys.some((key) => telemetry[key] !== next[key])) publish(next)
}
