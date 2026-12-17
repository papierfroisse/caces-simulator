import type { RapierCollider, RapierContext, RapierRigidBody } from '@react-three/rapier'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { BREAKING_SPEED, breakPallet, impact, type Motion } from './breakage'
import {
  CARTON,
  cartonMass,
  cartonPositions,
  goodsHeight,
  PALLET,
  WOOD_DENSITY,
  WOOD_PIECES,
  type PalletConfig,
  type WoodPiece,
} from './palletSpec'

type V3 = readonly [number, number, number]
type Rapier = RapierContext['rapier']
type World = RapierContext['world']

const WOOD_FRICTION = 0.6
const CARTON_FRICTION = 0.5
/** A crushed carton loses this share of its height. */
export const CRUSHED_HEIGHT = 0.72
/** s without damage after a body appears: the split itself must not count as a knock. */
const GRACE = 0.08

/** Body whose knocks are watched. */
interface Watched {
  body: RapierRigidBody
  /** Corners in the body's frame */
  corners: readonly V3[]
  before: Motion
  age: number
}

export interface Carton {
  unit: PalletUnit
  /** Centre in the pallet's frame while the film holds */
  at: V3
  /** Own body once the film has given way */
  loose: Watched | null
  crushed: boolean
  seed: number
}

/** Timbers still nailed together, or a single one. */
interface Timber extends Watched {
  pieces: readonly WoodPiece[]
}

/** Where a pallet is while nothing is near enough to touch it. */
export interface StoredPallet {
  config: PalletConfig
  index: number
  position: V3
  rotation: { x: number; y: number; z: number; w: number }
  /** Its bodies, once the truck comes close */
  unit: PalletUnit | null
}

export interface PalletUnit extends Watched {
  config: PalletConfig
  stored: StoredPallet
  /** Present while the film holds the goods on the pallet */
  goods: RapierCollider | null
  cartons: Carton[]
  /** False once timbers have come off. Its body is then the remaining frame, if any. */
  sound: boolean
}

export type LoadEvent = 'goods-lost' | 'pallet-broken'

const matrix = new Matrix4()
const ONE = new Vector3(1, 1, 1)
const p = new Vector3()
const q = new Quaternion()

export const bodyPose = (body: RapierRigidBody, out: Matrix4) =>
  out.compose(p.copy(body.translation() as Vector3), q.copy(body.rotation() as Quaternion), ONE)

const boxCorners = ([x, y, z]: V3, [cx, cy, cz]: V3 = [0, 0, 0]): V3[] =>
  [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k): V3 => [cx + (i * x) / 2, cy + (j * y) / 2, cz + (k * z) / 2])))

const motionOf = (body: RapierRigidBody): Motion => ({ linear: { ...body.linvel() }, angular: { ...body.angvel() } })

/** m around the truck within which pallets are real bodies: well beyond the forks and a falling load. */
const LIVE_RADIUS = 7
/** m further before an untouched pallet goes back to being just a pose */
const LIVE_MARGIN = 2
/** Bodies created per step, so that driving into an aisle never costs a frame */
const SPAWNS_PER_STEP = 10
/** Side of the squares in which the stored pallets are looked up, m */
const CELL = 4
const cellKey = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`

/**
 * Every pallet, carton and timber. Intact units are a single body; film, wood and cartons give way
 * when a knock is hard enough, and the pieces then live their own life.
 *
 * The warehouse holds thousands of pallets: only those near the truck have bodies, asleep until touched.
 * Further away they are poses, and turn real again exactly where they were left.
 */
export class LoadSystem {
  readonly stored: StoredPallet[]
  /** Pallets that are real at the moment */
  readonly units: PalletUnit[] = []
  /** Pallet about to become real, or to go back to being a pose */
  onLive: (unit: PalletUnit, live: boolean) => void = () => {}
  /** Broken wood. Index order is stable, so instances can be drawn from it. */
  readonly timbers: Timber[] = []
  onEvent: (event: LoadEvent, unit: PalletUnit) => void = () => {}
  onKnock: (speed: number, mass: number, kind: 'wood' | 'carton') => void = () => {}

  private readonly rapier: Rapier
  private readonly world: World
  private readonly random: () => number
  private readonly cells = new Map<string, Set<StoredPallet>>()

  constructor(rapier: Rapier, world: World, configs: readonly PalletConfig[], random: () => number = Math.random) {
    this.rapier = rapier
    this.world = world
    this.random = random
    this.stored = configs.map(({ position, rotationY }, index) => ({
      config: configs[index],
      index,
      position: [position[0], position[1] + 0.001, position[2]],
      rotation: { x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) },
      unit: null,
    }))
    for (const pallet of this.stored) this.file(pallet)
  }

  private file(pallet: StoredPallet) {
    const key = cellKey(pallet.position[0], pallet.position[2])
    const cell = this.cells.get(key)
    if (cell) cell.add(pallet)
    else this.cells.set(key, new Set([pallet]))
  }

  /** Call before each step: makes the pallets around (x, z) real, and lets go of the ones left behind. */
  stream(x: number, z: number, limit = SPAWNS_PER_STEP) {
    const found: { pallet: StoredPallet; distance: number }[] = []
    const reach = Math.ceil(LIVE_RADIUS / CELL)
    for (let i = -reach; i <= reach; i++)
      for (let k = -reach; k <= reach; k++)
        for (const pallet of this.cells.get(cellKey(x + i * CELL, z + k * CELL)) ?? []) {
          if (pallet.unit) continue
          const distance = Math.hypot(pallet.position[0] - x, pallet.position[2] - z)
          if (distance < LIVE_RADIUS) found.push({ pallet, distance })
        }
    if (found.length > limit) found.sort((a, b) => a.distance - b.distance)
    for (const { pallet } of found.slice(0, limit)) {
      const unit = this.createUnit(pallet)
      pallet.unit = unit
      this.units.push(unit)
      this.onLive(unit, true)
    }
    for (let i = this.units.length - 1; i >= 0; i--) {
      const unit = this.units[i]
      const { body, stored } = unit
      const at = body.translation()
      if (Math.hypot(at.x - x, at.z - z) < LIVE_RADIUS + LIVE_MARGIN) continue
      // What is broken or still moving stays real wherever it is.
      if (!unit.sound || (!unit.goods && unit.cartons.length > 0) || !body.isSleeping()) continue
      this.cells.get(cellKey(stored.position[0], stored.position[2]))?.delete(stored)
      stored.position = [at.x, at.y, at.z]
      stored.rotation = { ...body.rotation() }
      stored.unit = null
      this.file(stored)
      this.onLive(unit, false)
      this.units.splice(i, 1)
      this.remove(body)
    }
  }

  dispose() {
    for (const { body } of this.units) this.remove(body)
    for (const { body } of this.timbers) this.remove(body)
    for (const { cartons } of this.units) for (const { loose } of cartons) if (loose) this.remove(loose.body)
  }

  private remove(body: RapierRigidBody) {
    // On unmount the physics world may already be gone, and with it every body: ask it, not the body.
    if (this.world.getRigidBody(body.handle)) this.world.removeRigidBody(body)
  }

  private watch(body: RapierRigidBody, corners: readonly V3[]): Watched {
    return { body, corners, before: motionOf(body), age: 0 }
  }

  private box(size: V3, at: V3, density: number, friction: number) {
    return this.rapier.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
      .setTranslation(...at)
      .setDensity(density)
      .setFriction(friction)
      .setCollisionGroups(GROUPS.pallet)
  }

  private addWood(body: RapierRigidBody, pieces: readonly WoodPiece[], intact: boolean) {
    const deck = pieces.filter((piece) => piece.kind === 'deck' || piece.kind === 'stringer')
    const rest = intact ? pieces.filter((piece) => !deck.includes(piece)) : pieces
    for (const { size, at } of rest) this.world.createCollider(this.box(size, at, WOOD_DENSITY, WOOD_FRICTION), body)
    if (!intact) return
    // One slab for the whole deck: smoother for the forks than boards side by side.
    const thickness = PALLET.height - PALLET.entryTop
    const slab = this.box([PALLET.width, thickness, PALLET.length], [0, PALLET.entryTop + thickness / 2, 0], 0, WOOD_FRICTION)
    const mass = deck.reduce((sum, { size: [x, y, z] }) => sum + x * y * z, 0) * WOOD_DENSITY
    this.world.createCollider(slab.setMass(mass), body)
  }

  private createUnit(stored: StoredPallet): PalletUnit {
    const { config, position, rotation } = stored
    const { goods } = config
    const body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.dynamic()
        .setTranslation(...position)
        .setRotation(rotation)
        .setSleeping(true),
    )
    this.addWood(body, WOOD_PIECES, true)
    const height = goodsHeight(config)
    const block = this.box([PALLET.width - 0.01, height, PALLET.length - 0.01], [0, PALLET.height + height / 2, 0], 0, CARTON_FRICTION)
    const total = PALLET.height + height
    const filled = goods.layers > 0
    const unit: PalletUnit = {
      ...this.watch(body, boxCorners([PALLET.width, total, PALLET.length], [0, total / 2, 0])),
      config,
      stored,
      goods: filled ? this.world.createCollider(block.setMass(goods.mass), body) : null,
      cartons: [],
      sound: true,
    }
    unit.cartons = cartonPositions(goods.layers).map((at) => ({ unit, at, loose: null, crushed: false, seed: this.random() }))
    return unit
  }

  /** New body at `at` in the parent's frame, moving along with it. */
  private spawn(parent: RapierRigidBody, at: V3) {
    const pose = bodyPose(parent, matrix)
    p.set(...at).applyMatrix4(pose)
    const { x, y, z } = p
    const r = parent.rotation()
    const v = parent.velocityAtPoint({ x, y, z })
    return this.world.createRigidBody(
      this.rapier.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(r)
        .setLinvel(v.x, v.y, v.z)
        .setAngvel(parent.angvel())
        .setAngularDamping(0.3),
    )
  }

  /** The stretch film gives way: every carton is on its own. */
  private releaseGoods(unit: PalletUnit) {
    if (!unit.goods) return
    const mass = cartonMass(unit.config)
    // A hair smaller than its place, so that the stack does not burst open.
    const size: V3 = [CARTON.size - 0.006, CARTON.height - 0.001, CARTON.size - 0.006]
    for (const carton of unit.cartons) {
      const body = this.spawn(unit.body, carton.at)
      this.world.createCollider(this.box(size, [0, 0, 0], 0, CARTON_FRICTION).setMass(mass), body)
      carton.loose = this.watch(body, boxCorners(size))
    }
    this.world.removeCollider(unit.goods, true)
    unit.goods = null
    unit.age = 0
    this.onEvent('goods-lost', unit)
  }

  private breakWood(unit: PalletUnit, speed: number, at: V3) {
    this.releaseGoods(unit)
    const { frame, loose } = breakPallet(speed, at, this.random)
    if (loose.length === 0) return
    unit.sound = false
    const old = unit.body
    if (frame.length > 0) {
      const body = this.spawn(old, [0, 0, 0])
      this.addWood(body, frame, false)
      this.timbers.push({ ...this.watch(body, boxCorners([PALLET.width, PALLET.height, PALLET.length], [0, PALLET.height / 2, 0])), pieces: frame })
    }
    for (const piece of loose) {
      const body = this.spawn(old, piece.at)
      const local: WoodPiece = { ...piece, at: [0, 0, 0] }
      this.addWood(body, [local], false)
      // Nails letting go: a small spin, never an explosion.
      body.applyTorqueImpulse({ x: (this.random() - 0.5) * 0.06, y: 0, z: (this.random() - 0.5) * 0.06 }, true)
      this.timbers.push({ ...this.watch(body, boxCorners(piece.size)), pieces: [local] })
    }
    unit.body = this.timbers[this.timbers.length - loose.length - (frame.length > 0 ? 1 : 0)].body
    this.remove(old)
    this.onEvent('pallet-broken', unit)
  }

  /** Hardest knock on this body since the last step, with the corner that took it. */
  private knock(watched: Watched, dt: number) {
    const { body, before } = watched
    watched.age += dt
    if (body.isSleeping()) return null
    const after = motionOf(body)
    watched.before = after
    if (watched.age < GRACE) return null
    const rotation = q.copy(body.rotation() as Quaternion)
    const com = body.localCom()
    const points = watched.corners.map(([x, y, z]): V3 => {
      p.set(x - com.x, y - com.y, z - com.z).applyQuaternion(rotation)
      return [p.x, p.y, p.z]
    })
    const { speed, index } = impact(before, after, points, dt)
    return { speed, at: watched.corners[index] }
  }

  private *looseCartons() {
    for (const { goods, cartons } of this.units) {
      if (goods) continue
      for (const carton of cartons) if (carton.loose) yield carton as Carton & { loose: Watched }
    }
  }

  /** Call right after each physics step. `margin` multiplies what everything withstands. */
  step(dt: number, margin = 1) {
    for (const unit of this.units) {
      if (!unit.sound) continue
      const hit = this.knock(unit, dt)
      if (!hit) continue
      if (hit.speed > 0.6) this.onKnock(hit.speed, unit.body.mass(), 'wood')
      if (hit.speed > BREAKING_SPEED.film * margin) this.releaseGoods(unit)
      if (hit.speed > BREAKING_SPEED.wood * margin) this.breakWood(unit, hit.speed / margin, hit.at)
    }
    for (const carton of this.looseCartons()) {
      const hit = this.knock(carton.loose, dt)
      if (!hit) continue
      if (hit.speed > 1) this.onKnock(hit.speed, carton.loose.body.mass(), 'carton')
      if (hit.speed > BREAKING_SPEED.carton * margin && !carton.crushed) {
        carton.crushed = true
        carton.loose.body.collider(0).setHalfExtents({
          x: CARTON.size / 2 - 0.004,
          y: (CARTON.height * CRUSHED_HEIGHT) / 2,
          z: CARTON.size / 2 - 0.004,
        })
        carton.loose.age = 0
      }
    }
    for (const timber of this.timbers) {
      const hit = this.knock(timber, dt)
      if (hit && hit.speed > 1.2) this.onKnock(hit.speed, timber.body.mass(), 'wood')
    }
  }
}
