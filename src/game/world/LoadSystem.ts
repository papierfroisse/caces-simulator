import type { RapierCollider, RapierContext, RapierRigidBody } from '@react-three/rapier'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { goodsHeight, PALLET, WOOD_PIECES, type PalletConfig } from './palletSpec'

type V3 = readonly [number, number, number]

const ONE = new Vector3(1, 1, 1)
const p = new Vector3()
const q = new Quaternion()
const s = new Vector3()

export const bodyPose = (body: RapierRigidBody, out: Matrix4) =>
  out.compose(p.copy(body.translation() as Vector3), q.copy(body.rotation() as Quaternion), ONE)

export interface PalletUnit {
  config: PalletConfig
  index: number
  body: RapierRigidBody
  carried: boolean
}

/**
 * Every pallet of the warehouse. A stored pallet is a fixed body: nothing can make it fall.
 * Only the one on the forks moves. It is then a kinematic body that follows them and touches nothing
 * itself: the truck collides and weighs for it (see the cargo collider in Truck).
 */
export class LoadSystem {
  readonly units: PalletUnit[]
  /** Called when a pallet has changed place, to redraw only that one. */
  onMoved: (unit: PalletUnit) => void = () => {}

  private readonly rapier: RapierContext['rapier']
  private readonly world: RapierContext['world']

  constructor(rapier: RapierContext['rapier'], world: RapierContext['world'], configs: readonly PalletConfig[]) {
    this.rapier = rapier
    this.world = world
    this.units = configs.map((config, index) => ({ config, index, body: this.createBody(config), carried: false }))
  }

  dispose() {
    // On unmount the physics world may already be gone, and with it every body: ask it, not the body.
    for (const { body } of this.units) if (this.world.getRigidBody(body.handle)) this.world.removeRigidBody(body)
  }

  private createBody(config: PalletConfig) {
    const { position, rotationY } = config
    const body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.fixed()
        .setTranslation(...position)
        .setRotation({ x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) }),
    )
    const solid = (size: V3, at: V3) =>
      this.world.createCollider(
        this.rapier.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
          .setTranslation(...at)
          .setFriction(0.3)
          .setCollisionGroups(GROUPS.pallet),
        body,
      )
    for (const { kind, size, at } of WOOD_PIECES) if (kind === 'bottom' || kind === 'block') solid(size, at)
    // One slab for the whole deck, with the goods on it.
    const deck = PALLET.height - PALLET.entryTop
    solid([PALLET.width, deck, PALLET.length], [0, PALLET.entryTop + deck / 2, 0])
    const height = goodsHeight(config)
    solid([PALLET.width - 0.01, height, PALLET.length - 0.01], [0, PALLET.height + height / 2, 0])
    return body
  }

  private setGroups(unit: PalletUnit, groups: number) {
    const colliders: RapierCollider[] = Array.from({ length: unit.body.numColliders() }, (_, i) => unit.body.collider(i))
    for (const collider of colliders) collider.setCollisionGroups(groups)
  }

  pickUp(unit: PalletUnit) {
    unit.carried = true
    unit.body.setBodyType(this.rapier.RigidBodyType.KinematicPositionBased, true)
    this.setGroups(unit, GROUPS.none)
  }

  /** Call after each physics step, with the world pose given by the forks. */
  follow(unit: PalletUnit, pose: Matrix4) {
    pose.decompose(p, q, s)
    unit.body.setTranslation(p, true)
    unit.body.setRotation(q, true)
    this.onMoved(unit)
  }

  /** Leaves the pallet there for good, at height `y`. `pose` must be level. */
  setDown(unit: PalletUnit, pose: Matrix4, y: number) {
    pose.decompose(p, q, s)
    unit.carried = false
    unit.body.setTranslation({ x: p.x, y, z: p.z }, true)
    unit.body.setRotation(q, true)
    unit.body.setBodyType(this.rapier.RigidBodyType.Fixed, false)
    this.setGroups(unit, GROUPS.pallet)
    this.onMoved(unit)
  }
}
