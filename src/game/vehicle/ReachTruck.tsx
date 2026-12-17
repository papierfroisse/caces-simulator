import { useEffect, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { Quaternion, Vector3 } from 'three'
import { useGameStore, type Telemetry } from '../../store/useGameStore'
import { MAX_STEP } from '../engine/clock'
import { GROUPS } from '../engine/collisionGroups'
import { playScanBeep, stopTruckAudio, updateTruckAudio } from '../engine/truckAudio'
import { IDLE_INPUT, readDriveInput } from '../input/keyboard'
import { evaluateMissionDrop } from '../wms/missions'
import { START } from '../world/layout'
import type { PalletUnit } from '../world/LoadSystem'
import { aboveSlot } from '../world/rackSpec'
import { kmhToMs, msToKmh } from './driveModel'
import { ReachTruckModel } from './model/ReachTruckModel'
import { REACH_SPEC } from './reachSpec'
import type { TruckRig } from './truckRig'

const MAX_SPEED_MS = kmhToMs(14)
const CREEP_SPEED_MS = kmhToMs(2.8)
const ACCEL = 3.2
const BRAKE_DECEL = 6.5
const REGEN_DECEL = 3.5
const WHEELBASE = 1.4
const LIFT_SPEED = 0.65
const REACH_SPEED = 0.45
const TILT_SPEED = 0.12
const MAX_TILT = 0.085
const DROP_DELAY = 0.4

const BLADE_OFFSETS = [1, -1].map(
  (s) => new Vector3(s * REACH_SPEC.forkHalfSpread, -REACH_SPEC.forkThickness / 2, REACH_SPEC.forkLength / 2),
)

const q = new Quaternion()
const fwd = new Vector3()
const X_AXIS = new Vector3(1, 0, 0)

/**
 * Category 5 electric reach truck (6.3 m triplex mast + 0.72 m sliding reach).
 * Uses a direct upright Rapier RigidBody controller for rock-solid floor contact and narrow-aisle handling.
 */
export function ReachTruck({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const [run] = useState(() => useGameStore.getState().run)
  const [start] = useState(() => START[useGameStore.getState().place])
  const bodyRef = useRef<RapierRigidBody>(null)
  const bladeRefs = useRef<(RapierCollider | null)[]>([])
  const backrestRef = useRef<RapierCollider>(null)
  const lastLoad = useRef<{ unit: PalletUnit | null; emptyFor: number }>({ unit: null, emptyFor: 0 })
  const speedRef = useRef(0)

  useEffect(() => () => stopTruckAudio(), [])

  // Expose a lightweight vehicle handle so CameraRig and Lighting can read body pose seamlessly.
  useEffect(() => {
    const rig = rigRef.current
    const body = bodyRef.current
    if (!body) return
    rig.vehicle = { body } as TruckRig['vehicle']
    return () => {
      if (rig.vehicle?.body === body) rig.vehicle = null
    }
  }, [rigRef])

  useFrame((_, delta) => {
    const body = bodyRef.current
    if (!body) return
    const r = rigRef.current
    if (!r.vehicle) r.vehicle = { body } as TruckRig['vehicle']

    const dt = Math.min(delta, MAX_STEP)
    if (dt <= 0) return
    const game = useGameStore.getState()
    if (game.run !== run) return

    const operational = game.phase === 'driving' && game.keyOn
    const input = operational ? readDriveInput() : IDLE_INPUT
    const held = game.parkingBrake || !operational

    // Compute forward axis from body quaternion
    const rot = body.rotation()
    q.set(rot.x, rot.y, rot.z, rot.w)
    fwd.set(0, 0, 1).applyQuaternion(q)

    const currentVel = body.linvel()
    const currentFwd = currentVel.x * fwd.x + currentVel.z * fwd.z
    // If physics stopped the truck against a rack/wall, immediately yield speedRef instead of ramming
    let speed = Math.abs(currentFwd - speedRef.current) > 0.35 ? currentFwd : speedRef.current

    if (held) {
      speed = 0
    } else {
      const throttle = Number(input.forward) - Number(input.backward)
      const maxSpd = game.creep ? CREEP_SPEED_MS : MAX_SPEED_MS
      if (input.brake) {
        speed = Math.abs(speed) <= BRAKE_DECEL * dt ? 0 : speed - Math.sign(speed) * BRAKE_DECEL * dt
      } else if (throttle !== 0) {
        const opposing = throttle * speed < -0.1
        const rate = opposing ? BRAKE_DECEL : ACCEL
        speed = Math.max(-maxSpd, Math.min(maxSpd, speed + throttle * rate * dt))
      } else {
        speed = Math.abs(speed) <= REGEN_DECEL * dt ? 0 : speed - Math.sign(speed) * REGEN_DECEL * dt
      }
    }
    speedRef.current = speed

    // Smooth agile steering
    const steerTarget = (Number(input.left) - Number(input.right)) * 0.95
    const steerDiff = steerTarget - r.steerAngle
    const maxSteerStep = 2.6 * dt
    r.steerAngle += Math.abs(steerDiff) <= maxSteerStep ? steerDiff : Math.sign(steerDiff) * maxSteerStep

    const yawRate = !held && Math.abs(speed) > 0.04 ? (speed / WHEELBASE) * Math.tan(r.steerAngle * 0.85) : 0
    body.setLinvel({ x: fwd.x * speed, y: currentVel.y, z: fwd.z * speed }, true)
    body.setAngvel({ x: 0, y: yawRate, z: 0 }, true)

    // Triplex mast lift (0..6.3 m), reach extension (0..0.72 m), and fork tilt
    const liftDir = Number(input.raise) - Number(input.lower)
    const nextLift = Math.max(0, Math.min(REACH_SPEC.maxLift, r.mast.lift + liftDir * LIFT_SPEED * dt))
    const liftVelocity = (nextLift - r.mast.lift) / dt
    const tiltDir = Number(input.tiltBack) - Number(input.tiltForward)
    const nextTilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, r.mast.tilt + tiltDir * TILT_SPEED * dt))
    r.mast = { lift: nextLift, liftVelocity, tilt: nextTilt }

    const reachDir = Number(input.reachOut) - Number(input.reachIn)
    r.reach = Math.max(0, Math.min(REACH_SPEC.maxReach, r.reach + reachDir * REACH_SPEED * dt))

    // Update fork & backrest colliders directly on the dynamic ReachTruck body (no infinite-mass kinematic crush)
    const at = body.translation()
    const forkBaseY = REACH_SPEC.loweredTop + r.mast.lift
    const forkBaseZ = REACH_SPEC.retractedFaceZ + r.reach
    const forkRot = q.setFromAxisAngle(X_AXIS, -r.mast.tilt)
    bladeRefs.current.forEach((col, i) => {
      if (!col) return
      const off = BLADE_OFFSETS[i]
      col.setTranslationWrtParent({ x: off.x, y: forkBaseY + off.y, z: forkBaseZ + off.z })
      col.setRotationWrtParent(forkRot)
    })
    if (backrestRef.current) {
      backrestRef.current.setTranslationWrtParent({ x: 0, y: forkBaseY + 0.45, z: forkBaseZ - 0.02 })
      backrestRef.current.setRotationWrtParent(forkRot)
    }

    // Pure geometric fork-load detection (zero Rapier WASM contact-pair borrow calls)
    const forkCenterDist = REACH_SPEC.retractedFaceZ + r.reach + REACH_SPEC.forkLength * 0.5
    const fx = at.x + fwd.x * forkCenterDist
    const fy = at.y + REACH_SPEC.loweredTop + r.mast.lift
    const fz = at.z + fwd.z * forkCenterDist
    let carried: PalletUnit | null = null
    for (const unit of r.loads?.units ?? []) {
      if (!unit.sound || !unit.goods) continue
      const uPos = unit.body.translation()
      if (Math.hypot(uPos.x - fx, uPos.z - fz) < 0.55 && Math.abs(uPos.y - fy) < 0.22) {
        carried = unit
        break
      }
    }
    const loadKg = carried?.goods ? Math.round(carried.body.mass() / 5) * 5 : 0
    r.loadKg = loadKg
    if (carried && (liftVelocity !== 0 || reachDir !== 0)) carried.body.wakeUp()

    // WMS pickup & drop detection (supports high-reserve levels 3 & 4!)
    if (carried && loadKg > 50) {
      lastLoad.current.unit = carried
      lastLoad.current.emptyFor = 0
      if (game.mission?.status === 'pickup' && carried.config.id === game.mission.palletId) {
        playScanBeep(false)
        game.markMissionPicked()
      }
    } else if (lastLoad.current.unit) {
      lastLoad.current.emptyFor += dt
      if (lastLoad.current.emptyFor >= DROP_DELAY) {
        const unit = lastLoad.current.unit
        lastLoad.current.unit = null
        if (game.mission && game.mission.palletId === unit.config.id) {
          const pos = unit.body.translation()
          const intact = Boolean(unit.goods && unit.sound)
          const outcome = evaluateMissionDrop(game.mission, unit.config.id, [pos.x, pos.y, pos.z], intact)
          if (outcome === 'completed') {
            playScanBeep(true)
            game.completeMission()
          } else if (outcome === 'wrong-place') {
            game.setNotice('mission-wrong')
          }
        }
      }
    }

    updateTruckAudio({
      active: operational,
      speedMs: speed,
      liftVelocity,
      loadKg,
    })

    const truckYaw = Math.atan2(fwd.x, fwd.z)
    const carriedPos = carried?.body.translation() ?? null
    publishTelemetry({
      speedKmh: Math.round(msToKmh(speed) * 10) / 10 || 0,
      forkHeightCm: Math.round((REACH_SPEC.loweredTop + r.mast.lift) * 100),
      tiltDeg: Math.round((r.mast.tilt * 1800) / Math.PI) / 10 || 0,
      steerDeg: Math.round((r.steerAngle * 180) / Math.PI) || 0,
      loadKg,
      batteryPercent: 84,
      engagement: 'away',
      aboveSlot: loadKg > 0 && carriedPos !== null && aboveSlot(carriedPos.x, carriedPos.y, carriedPos.z),
      truckX: Math.round(at.x * 2) / 2,
      truckZ: Math.round(at.z * 2) / 2,
      truckYaw: Math.round(truckYaw * 20) / 20,
    })
  })

  return (
    <>
      <RigidBody
        ref={bodyRef}
        type="dynamic"
        colliders={false}
        position={[start[0], 0.02, start[2]]}
        enabledRotations={[false, true, false]}
        canSleep={false}
      >
        {/* Main floor-contacting chassis collider (bottom at y = 0) */}
        <CuboidCollider
          args={[0.6, 0.56, 0.96]}
          position={[0, 0.56, 0.06]}
          mass={3400}
          friction={0}
          collisionGroups={GROUPS.truck}
        />
        {BLADE_OFFSETS.map((offset, i) => (
          <CuboidCollider
            key={offset.x}
            ref={(c) => void (bladeRefs.current[i] = c)}
            args={[REACH_SPEC.forkWidth / 2, REACH_SPEC.forkThickness / 2, REACH_SPEC.forkLength / 2]}
            position={[offset.x, REACH_SPEC.loweredTop + offset.y, REACH_SPEC.retractedFaceZ + offset.z]}
            density={0}
            friction={0.25}
            collisionGroups={GROUPS.truck}
          />
        ))}
        <CuboidCollider
          ref={backrestRef}
          args={[0.42, 0.45, 0.02]}
          position={[0, REACH_SPEC.loweredTop + 0.45, REACH_SPEC.retractedFaceZ - 0.02]}
          density={0}
          friction={0.25}
          collisionGroups={GROUPS.truck}
        />
        <ReachTruckModel rigRef={rigRef} />
      </RigidBody>
    </>
  )
}

function publishTelemetry(next: Telemetry) {
  const { telemetry, publish } = useGameStore.getState()
  const keys = Object.keys(next) as (keyof Telemetry)[]
  if (keys.some((key) => telemetry[key] !== next[key])) publish(next)
}
