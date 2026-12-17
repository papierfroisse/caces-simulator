import type { RapierRigidBody } from '@react-three/rapier'
import type { EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { LoadSystem, PalletUnit } from '../world/LoadSystem'
import type { MastState } from './mastModel'
import { FORKS, MAST } from './truckSpec'

/** Live simulation state, mutated every frame. The store only gets rounded copies. */
export interface TruckRig {
  vehicle: EcctrlVehicleHandle | null
  mast: MastState
  steerAngle: number
  battery: number
  loads: LoadSystem | null
  /** Pallet on the forks */
  carried: PalletUnit | null
  /** kg resting on the forks */
  loadKg: number
}

export const createTruckRig = (): TruckRig => ({
  vehicle: null,
  mast: { lift: 0, liftVelocity: 0, tilt: 0 },
  steerAngle: 0,
  battery: 0.8,
  loads: null,
  carried: null,
  loadKg: 0,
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
