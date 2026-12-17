import type { RapierContext, RapierRigidBody } from '@react-three/rapier'
import { Matrix4, Vector3 } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { bodyPose } from './LoadSystem'
import { bayX, RACK, RACKS, toWorld, uprightX, type RackConfig } from './rackSpec'

const { uprightWidth, uprightHeight, depth, beamHeight, beamDepth, bayWidth, levels } = RACK
export const POST_DEPTH = 0.08
export const POST_Z = depth / 2 - POST_DEPTH / 2
const BEAM_Z = depth / 2 - beamDepth / 2
const FRICTION = 0.4

/**
 * N·s received within about 0.15 s, for a truck of about 4300 kg. Estimates: a knock worth reporting,
 * and a post bent for good (about 6 km/h). Racks are fixed bodies: they never fall.
 */
export const RACK_LIMITS = { knock: 1500, bend: 7000 } as const
const SHOCK_TIME = 0.15

interface Part {
  body: RapierRigidBody
  shock: number
}
export interface RackFrame extends Part {
  rack: RackConfig
  index: number
  /** Front post (-Z side), rear post */
  bent: [boolean, boolean]
}
export interface RackBeam extends Part {
  rack: RackConfig
  bay: number
}

/** A light touch, or a hard knock that may have bent a post */
export type RackEvent = 'rack-touched' | 'rack-hit'

const inverse = new Matrix4()
const point = new Vector3()

/** Fixed racks that feel the knocks of the truck and of its load. */
export class RackSystem {
  readonly frames: RackFrame[] = []
  readonly beams: RackBeam[] = []
  onEvent: (event: RackEvent, impulse: number) => void = () => {}
  private readonly parts = new Map<number, RackFrame | RackBeam>()
  private readonly world: RapierContext['world']

  constructor(rapier: RapierContext['rapier'], world: RapierContext['world']) {
    this.world = world
    const place = (rack: RackConfig, x: number, y: number, z: number) => {
      const [wx, wz] = toWorld(rack, x, z)
      const turn = (rack.quarterTurns * Math.PI) / 4
      const desc = rapier.RigidBodyDesc.fixed()
        .setTranslation(wx, y, wz)
        .setRotation({ x: 0, y: Math.sin(turn), z: 0, w: Math.cos(turn) })
      return world.createRigidBody(desc)
    }
    const solid = (body: RapierRigidBody, half: [number, number, number], at: [number, number, number]) =>
      world.createCollider(
        rapier.ColliderDesc.cuboid(...half).setTranslation(...at).setFriction(FRICTION).setCollisionGroups(GROUPS.structure),
        body,
      )
    for (const rack of RACKS) {
      for (let index = 0; index <= rack.bays; index++) {
        const body = place(rack, uprightX(rack, index), 0, 0)
        for (const side of [-1, 1])
          solid(body, [uprightWidth / 2, uprightHeight / 2, POST_DEPTH / 2], [0, uprightHeight / 2, side * POST_Z])
        this.add(this.frames, { rack, index, body, shock: 0, bent: [false, false] })
      }
      for (let bay = 0; bay < rack.bays; bay++)
        for (const height of levels.slice(1))
          for (const side of [-1, 1]) {
            const body = place(rack, bayX(rack, bay), height - beamHeight / 2, side * BEAM_Z)
            solid(body, [bayWidth / 2 - 0.004, beamHeight / 2, beamDepth / 2], [0, 0, 0])
            this.add(this.beams, { rack, bay, body, shock: 0 })
          }
    }
  }

  private add<T extends RackFrame | RackBeam>(list: T[], part: T) {
    list.push(part)
    this.parts.set(part.body.handle, part)
  }

  dispose() {
    for (const { body } of this.parts.values())
      if (this.world.getRigidBody(body.handle)) this.world.removeRigidBody(body)
  }

  /** Call after each physics step with the truck's body. */
  step(truck: RapierRigidBody, dt: number) {
    for (const part of this.parts.values()) part.shock *= Math.exp(-dt / SHOCK_TIME)
    for (let i = 0; i < truck.numColliders(); i++) {
      const collider = truck.collider(i)
      this.world.contactPairsWith(collider, (other) => {
        const part = this.parts.get(other.parent()?.handle ?? -1)
        if (!part) return
        this.world.contactPair(collider, other, (manifold) => {
          // Forks resting on a beam push it down: that is its job, not a knock.
          const normal = manifold.normal()
          const sideways = Math.hypot(normal.x, normal.z)
          for (let c = 0; c < manifold.numContacts(); c++) part.shock += manifold.contactImpulse(c) * sideways
        })
        if (part.shock < RACK_LIMITS.knock) return
        const { shock } = part
        if (shock <= RACK_LIMITS.bend) return this.onEvent('rack-touched', shock)
        if ('bent' in part) {
          point.copy(truck.translation() as Vector3).applyMatrix4(bodyPose(part.body, inverse).invert())
          part.bent[point.z < 0 ? 0 : 1] = true
        }
        this.onEvent('rack-hit', shock)
      })
    }
  }
}
