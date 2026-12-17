import type { RapierRigidBody } from '@react-three/rapier'
import type { EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { PalletConfig } from '../world/palletSpec'
import type { MastState } from './mastModel'
import { FORKS, MAST } from './truckSpec'

export interface PalletHandle {
  config: PalletConfig
  body: RapierRigidBody
}

/** Live simulation state, mutated every frame. The store only gets rounded copies. */
export interface TruckRig {
  vehicle: EcctrlVehicleHandle | null
  mast: MastState
  steerAngle: number
  battery: number
  pallets: Map<string, PalletHandle>
  /** Pallet held by the forks and its pose relative to them. */
  carried: { pallet: PalletHandle; inFork: Matrix4; mass: number } | null
}

export const createTruckRig = (): TruckRig => ({
  vehicle: null,
  mast: { lift: 0, liftVelocity: 0, tilt: 0 },
  steerAngle: 0,
  battery: 0.8,
  pallets: new Map(),
  carried: null,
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
