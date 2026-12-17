import type { RapierRigidBody } from '@react-three/rapier'
import type { EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { LoadSystem } from '../world/LoadSystem'
import type { MastState } from './mastModel'
import { FORKS, MAST } from './truckSpec'

/** Live simulation state, mutated every frame. The store only gets rounded copies. */
export interface TruckRig {
  vehicle: EcctrlVehicleHandle | null
  mast: MastState
  /** Cat. 5 reach truck mast extension (m, 0 = retracted, 0.72 = extended) */
  reach: number
  steerAngle: number
  battery: number
  loads: LoadSystem | null
  /** kg resting on the forks */
  loadKg: number
  /** On-foot operator state (Cat. 1A order picking mode) */
  operator: {
    onFoot: boolean
    position: Vector3
    yaw: number
    carryingCarton: boolean
  }
}

export const createTruckRig = (): TruckRig => ({
  vehicle: null,
  mast: { lift: 0, liftVelocity: 0, tilt: 0 },
  reach: 0,
  steerAngle: 0,
  battery: 0.8,
  loads: null,
  loadKg: 0,
  operator: {
    onFoot: false,
    position: new Vector3(),
    yaw: 0,
    carryingCarton: false,
  },
})

const ONE = new Vector3(1, 1, 1)
const position = new Vector3()
const rotation = new Quaternion()
const X_AXIS = new Vector3(1, 0, 0)

/** Fork frame (origin: heel, top of the blades) in the truck's frame. */
export function forkMatrix(mast: MastState, out: Matrix4): Matrix4 {
  rotation.setFromAxisAngle(X_AXIS, -mast.tilt)
  position
    .set(0, FORKS.loweredTop + mast.lift - MAST.pivot.y, FORKS.faceZ - MAST.pivot.z)
    .applyQuaternion(rotation)
  position.y += MAST.pivot.y
  position.z += MAST.pivot.z
  return out.compose(position, rotation, ONE)
}

export function bodyMatrix(body: RapierRigidBody, out: Matrix4): Matrix4 {
  return out.compose(position.copy(body.translation()), rotation.copy(body.rotation()), ONE)
}
