import type { RapierContext, RapierRigidBody } from '@react-three/rapier'
import { Matrix4, Vector3 } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { bodyPose } from './LoadSystem'
import { bayX, isTunnelOpening, RACK, RACKS, toWorld, uprightX, type RackConfig } from './rackSpec'

const { uprightWidth, uprightHeight, depth, beamHeight, beamDepth, bayWidth, levels } = RACK
export const POST_DEPTH = 0.08
export const POST_Z = depth / 2 - POST_DEPTH / 2
const BEAM_Z = depth / 2 - beamDepth / 2
const FRICTION = 0.4
/** kg, usual steel sections */
const FRAME_MASS = 95
const BEAM_MASS = 22

/**
 * What a rack withstands, N·s received within about 0.15 s. Estimates, for a truck of about 4300 kg:
 * a knock worth reporting, a post bent for good, and a post torn off (1.5 m/s lost at once).
 */
export const RACK_LIMITS = { knock: 600, bend: 1700, collapse: 6400 } as const
/** With the training margin: bends from about 6 km/h, gives way from about 13 km/h. */
export const TRAINING_RACK_LIMITS: RackLimits = { knock: 1500, bend: 7000, collapse: 16000 }
type RackLimits = Record<keyof typeof RACK_LIMITS, number>
const SHOCK_TIME = 0.15

interface Part {
  body: RapierRigidBody
  shock: number
  fallen: boolean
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
  /** Rank among the beams of its rack */
  slot: number
}

/** A light touch, a post bent for good, a frame or beam torn off */
export type RackEvent = 'rack-touched' | 'rack-hit' | 'rack-collapsed'

const inverse = new Matrix4()
const point = new Vector3()

/** Racks stand on their own until a truck hits them: then posts bend, or a frame goes down with its beams. */
export class RackSystem {
  readonly frames: RackFrame[] = []
  readonly beams: RackBeam[] = []
  onEvent: (event: RackEvent, impulse: number) => void = () => {}
  /** Bent or fallen parts */
  readonly damaged = new Set<RackFrame | RackBeam>()
  private readonly parts = new Map<number, RackFrame | RackBeam>()
  /** Parts knocked a moment ago */
  private readonly shaken = new Set<Part>()
  private readonly world: RapierContext['world']
  private readonly dynamic: number

  constructor(rapier: RapierContext['rapier'], world: RapierContext['world']) {
    this.world = world
    this.dynamic = rapier.RigidBodyType.Dynamic
    const place = (rack: RackConfig, x: number, y: number, z: number) => {
      const [wx, wz] = toWorld(rack, x, z)
      const turn = (rack.quarterTurns * Math.PI) / 4
      const desc = rapier.RigidBodyDesc.fixed()
        .setTranslation(wx, y, wz)
        .setRotation({ x: 0, y: Math.sin(turn), z: 0, w: Math.cos(turn) })
      return world.createRigidBody(desc)
    }
    const solid = (body: RapierRigidBody, half: [number, number, number], at: [number, number, number], mass: number) =>
      world.createCollider(
        rapier.ColliderDesc.cuboid(...half).setTranslation(...at).setMass(mass).setFriction(FRICTION).setCollisionGroups(GROUPS.structure),
        body,
      )
    for (const rack of RACKS) {
      for (let index = 0; index <= rack.bays; index++) {
        const body = place(rack, uprightX(rack, index), 0, 0)
        for (const side of [-1, 1])
          solid(body, [uprightWidth / 2, uprightHeight / 2, POST_DEPTH / 2], [0, uprightHeight / 2, side * POST_Z], FRAME_MASS / 2)
        this.add(this.frames, { rack, index, body, shock: 0, fallen: false, bent: [false, false] })
      }
      let slot = 0
      for (let bay = 0; bay < rack.bays; bay++)
        for (let level = 1; level < levels.length; level++) {
          if (isTunnelOpening(rack, bay, level)) continue
          const height = levels[level]
          for (const side of [-1, 1]) {
            const body = place(rack, bayX(rack, bay), height - beamHeight / 2, side * BEAM_Z)
            solid(body, [bayWidth / 2 - 0.004, beamHeight / 2, beamDepth / 2], [0, 0, 0], BEAM_MASS)
            this.add(this.beams, { rack, bay, slot: slot++, body, shock: 0, fallen: false })
          }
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

  private release(part: RackFrame | RackBeam) {
    if (part.fallen) return
    this.damaged.add(part)
    part.fallen = true
    part.body.setBodyType(this.dynamic, true)
  }

  private collapse(part: RackFrame | RackBeam) {
    this.release(part)
    if (!('index' in part)) return
    for (const beam of this.beams)
      if (beam.rack === part.rack && (beam.bay === part.index || beam.bay === part.index - 1)) this.release(beam)
  }

  /** Call after each physics step with the truck's body. */
  step(truck: RapierRigidBody, dt: number, limits: RackLimits = RACK_LIMITS) {
    for (const part of this.shaken) {
      part.shock *= Math.exp(-dt / SHOCK_TIME)
      if (part.shock < 1) this.shaken.delete(part)
    }
    const toCollapse: { part: RackFrame | RackBeam; shock: number }[] = []
    const events: { event: RackEvent; shock: number }[] = []
    for (let i = 0; i < truck.numColliders(); i++) {
      const collider = truck.collider(i)
      // Collect touching colliders first, then query manifolds outside contactPairsWith (no nested WASM world borrow).
      const touching: Parameters<Parameters<typeof this.world.contactPairsWith>[1]>[0][] = []
      this.world.contactPairsWith(collider, (other) => {
        touching.push(other)
      })
      for (const other of touching) {
        const part = this.parts.get(other.parent()?.handle ?? -1)
        if (!part || part.fallen) continue
        this.shaken.add(part)
        this.world.contactPair(collider, other, (manifold) => {
          // Forks resting on a beam push it down: that is its job, not a knock.
          const normal = manifold.normal()
          const sideways = Math.hypot(normal.x, normal.z)
          for (let c = 0; c < manifold.numContacts(); c++) part.shock += manifold.contactImpulse(c) * sideways
        })
        if (part.shock < limits.knock) continue
        const { shock } = part
        if (shock > limits.collapse) {
          toCollapse.push({ part, shock })
          continue
        }
        if (shock <= limits.bend) {
          events.push({ event: 'rack-touched', shock })
          continue
        }
        if ('bent' in part) {
          point.copy(truck.translation() as Vector3).applyMatrix4(bodyPose(part.body, inverse).invert())
          part.bent[point.z < 0 ? 0 : 1] = true
          this.damaged.add(part)
        }
        events.push({ event: 'rack-hit', shock })
      }
    }
    // Mutate Rapier bodies ONLY after contactPairsWith borrows are released (prevents Rust RefCell panic).
    for (const { part, shock } of toCollapse) {
      if (part.fallen) continue
      this.collapse(part)
      this.onEvent('rack-collapsed', shock)
    }
    for (const { event, shock } of events) this.onEvent(event, shock)
  }
}
