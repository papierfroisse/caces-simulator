import { Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { Quaternion, Vector3 } from 'three'
import { useGameStore, type Telemetry } from '../../store/useGameStore'
import { MAX_STEP } from '../engine/clock'
import { GROUPS } from '../engine/collisionGroups'
import { playScanBeep, stopTruckAudio, updateTruckAudio } from '../engine/truckAudio'
import { IDLE_INPUT, readDriveInput } from '../input/keyboard'
import { activePickingLine, isInActiveProcessZone } from '../wms/pickingOrders'
import { HALL, START } from '../world/layout'
import { kmhToMs, msToKmh } from './driveModel'
import { Cat1AGlbModel } from './model/Cat1AGlbModel'
import { CarriedCarton, OrderPickerModel, PICKER_PALLET_Z } from './model/OrderPickerModel'
import type { TruckRig } from './truckRig'

const MAX_SPEED_MS = kmhToMs(12)
const CREEP_SPEED_MS = kmhToMs(3)
const ACCEL = 3.5
const BRAKE_DECEL = 7.0
const REGEN_DECEL = 4.0
const WHEELBASE = 1.65
const MAX_STEER = 0.95
const STEER_RATE = 2.8
const WALK_SPEED = 2.8
const TURN_SPEED = 2.2
const PICK_RANGE = 2.6
const BOARD_RANGE = 2.4

const q = new Quaternion()
const fwd = new Vector3()

/**
 * Category 1A low-level order picker with on-foot walking and carton picking.
 * Uses a direct upright Rapier RigidBody controller for zero floor-clipping and crisp aisle agility.
 */
export function OrderPicker({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const [run] = useState(() => useGameStore.getState().run)
  const [start] = useState(() => START[useGameStore.getState().place])
  const bodyRef = useRef<RapierRigidBody>(null)
  const speedRef = useRef(0)

  useEffect(() => () => stopTruckAudio(), [])

  useEffect(() => {
    const rig = rigRef.current
    const body = bodyRef.current
    if (!body) return
    rig.vehicle = { body } as TruckRig['vehicle']
    return () => {
      if (rig.vehicle?.body === body) rig.vehicle = null
    }
  }, [rigRef])

  // Handle E (board / dismount) and F (pick / place carton / validate process station)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey) return
      const s = useGameStore.getState()
      if (s.phase !== 'driving' || s.vehicleType !== 'cat1a') return
      const body = bodyRef.current
      if (!body) return
      const rig = rigRef.current
      const op = rig.operator
      const pos = body.translation()
      const rot = body.rotation()
      q.set(rot.x, rot.y, rot.z, rot.w)
      fwd.set(0, 0, 1).applyQuaternion(q)
      const yaw = Math.atan2(fwd.x, fwd.z)

      if (e.code === 'KeyE') {
        if (!op.onFoot) {
          if (Math.abs(s.telemetry.speedKmh) > 1.8) return
          op.onFoot = true
          op.position.set(pos.x + Math.cos(yaw) * 0.95, 0, pos.z - Math.sin(yaw) * 0.95)
          op.yaw = yaw
          s.setPickerState({ onFoot: true })
          return
        }
        const dist = Math.hypot(op.position.x - pos.x, op.position.z - pos.z)
        if (dist <= BOARD_RANGE && !op.carryingCarton) {
          op.onFoot = false
          s.setPickerState({ onFoot: false })
        }
        return
      }

      if (e.code === 'KeyF') {
        const order = s.pickingOrder
        if (!op.onFoot && order && order.stage !== 'picking' && Math.abs(s.telemetry.speedKmh) < 3.5) {
          if (isInActiveProcessZone(order, pos.x, pos.z)) {
            playScanBeep(order.stage === 'expedition')
            s.validateProcessStep()
          }
          return
        }
        if (!op.onFoot) return
        const line = order ? activePickingLine(order) : null
        if (!op.carryingCarton && line) {
          const distToPallet = Math.hypot(op.position.x - line.position[0], op.position.z - line.position[2])
          if (distToPallet <= PICK_RANGE) {
            op.carryingCarton = true
            playScanBeep(false)
            s.setPickerState({ carryingCarton: true })
          }
          return
        }
        if (op.carryingCarton) {
          const px = pos.x + Math.sin(yaw) * PICKER_PALLET_Z
          const pz = pos.z + Math.cos(yaw) * PICKER_PALLET_Z
          const distToPrep = Math.hypot(op.position.x - px, op.position.z - pz)
          if (distToPrep <= PICK_RANGE) {
            op.carryingCarton = false
            playScanBeep(true)
            s.placePickedCarton()
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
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

    const op = r.operator
    const operational = game.phase === 'driving' && game.keyOn
    const input = game.phase === 'driving' ? readDriveInput() : IDLE_INPUT

    const rot = body.rotation()
    q.set(rot.x, rot.y, rot.z, rot.w)
    fwd.set(0, 0, 1).applyQuaternion(q)
    const bodyYaw = Math.atan2(fwd.x, fwd.z)
    const currentVel = body.linvel()

    if (op.onFoot) {
      speedRef.current = 0
      body.setLinvel({ x: 0, y: currentVel.y, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      const moveZ = Number(input.forward) - Number(input.backward)
      const turn = Number(input.left) - Number(input.right)
      op.yaw += turn * TURN_SPEED * dt
      op.position.x = Math.max(-HALL.width / 2 + 0.6, Math.min(HALL.width / 2 - 0.6, op.position.x + Math.sin(op.yaw) * moveZ * WALK_SPEED * dt))
      op.position.z = Math.max(-HALL.length / 2 + 0.6, Math.min(HALL.length / 2 - 0.6, op.position.z + Math.cos(op.yaw) * moveZ * WALK_SPEED * dt))
      updateTruckAudio({ active: false, speedMs: 0, liftVelocity: 0, loadKg: 0 })
    } else {
      const held = game.parkingBrake || !operational
      const currentFwd = currentVel.x * fwd.x + currentVel.z * fwd.z
      let speed = Math.abs(currentFwd - speedRef.current) > 1.2 ? currentFwd : speedRef.current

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

      const steerTarget = (Number(input.left) - Number(input.right)) * MAX_STEER
      const diff = steerTarget - r.steerAngle
      const maxStep = STEER_RATE * dt
      r.steerAngle += Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep

      const yawRate = !held && Math.abs(speed) > 0.04 ? (speed / WHEELBASE) * Math.tan(r.steerAngle * 0.85) : 0
      body.setLinvel({ x: fwd.x * speed, y: currentVel.y, z: fwd.z * speed }, true)
      body.setAngvel({ x: 0, y: yawRate, z: 0 }, true)

      updateTruckAudio({ active: operational, speedMs: speed, liftVelocity: 0, loadKg: 0 })
    }

    const bodyPos = body.translation()

    // Update proximity flags for crisp HUD prompts (picking on foot + northern process stations)
    const line = game.pickingOrder ? activePickingLine(game.pickingOrder) : null
    const px = bodyPos.x + Math.sin(bodyYaw) * PICKER_PALLET_Z
    const pz = bodyPos.z + Math.cos(bodyYaw) * PICKER_PALLET_Z
    const nearTargetPallet = op.onFoot && !op.carryingCarton && line !== null && Math.hypot(op.position.x - line.position[0], op.position.z - line.position[2]) <= PICK_RANGE
    const nearPrepPallet = op.onFoot && op.carryingCarton && Math.hypot(op.position.x - px, op.position.z - pz) <= PICK_RANGE
    const nearPicker = op.onFoot && !op.carryingCarton && Math.hypot(op.position.x - bodyPos.x, op.position.z - bodyPos.z) <= BOARD_RANGE
    const inProcessZone = !op.onFoot && game.pickingOrder !== null && isInActiveProcessZone(game.pickingOrder, bodyPos.x, bodyPos.z)

    if (
      game.pickerState.nearTargetPallet !== nearTargetPallet ||
      game.pickerState.nearPrepPallet !== nearPrepPallet ||
      game.pickerState.nearPicker !== nearPicker ||
      game.pickerState.inProcessZone !== inProcessZone
    ) {
      game.setPickerState({ nearTargetPallet, nearPrepPallet, nearPicker, inProcessZone })
    }

    const trackX = op.onFoot ? op.position.x : bodyPos.x
    const trackZ = op.onFoot ? op.position.z : bodyPos.z
    const trackYaw = op.onFoot ? op.yaw : bodyYaw
    publishTelemetry({
      speedKmh: op.onFoot ? 0 : Math.round(msToKmh(speedRef.current) * 10) / 10 || 0,
      forkHeightCm: 9,
      tiltDeg: 0,
      steerDeg: Math.round((r.steerAngle * 180) / Math.PI) || 0,
      loadKg: (game.pickingOrder ? game.pickingOrder.lines.reduce((s, l) => s + l.picked, 0) : 0) * 18,
      batteryPercent: 86,
      engagement: 'away',
      aboveSlot: false,
      truckX: Math.round(trackX * 2) / 2,
      truckZ: Math.round(trackZ * 2) / 2,
      truckYaw: Math.round(trackYaw * 20) / 20,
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
          args={[0.4, 0.52, 1.3]}
          position={[0, 0.52, -0.14]}
          mass={1400}
          friction={0}
          collisionGroups={GROUPS.truck}
        />
        <Suspense fallback={<OrderPickerModel rigRef={rigRef} />}>
          <Cat1AGlbModel rigRef={rigRef} />
        </Suspense>
      </RigidBody>
      <CarriedCarton rigRef={rigRef} />
    </>
  )
}

function publishTelemetry(next: Telemetry) {
  const { telemetry, publish } = useGameStore.getState()
  const keys = Object.keys(next) as (keyof Telemetry)[]
  if (keys.some((key) => telemetry[key] !== next[key])) publish(next)
}
