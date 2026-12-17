import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAfterPhysicsStep, useRapier } from '@react-three/rapier'
import { BoxGeometry, DynamicDrawUsage, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Vector3, type Group, type BufferGeometry, type InstancedMesh } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { box, merge, roundedBox } from '../engine/geometry'
import { playKnock } from '../engine/sounds'
import { cardboardNormalTexture, cardboardRoughnessTexture, cardboardTexture, woodNormalTexture, woodTexture } from '../engine/textures'
import type { TruckRig } from '../vehicle/truckRig'
import { FarStock } from './FarStock'
import { START } from './layout'
import { bodyPose, CRUSHED_HEIGHT, LoadSystem, type PalletUnit } from './LoadSystem'
import { TRAINING_MARGIN } from './breakage'
import { CARTON, cartonsPerLayer, goodsHeight, PALLET, PALLETS, WOOD_PIECES } from './palletSpec'

const wood = new MeshStandardMaterial({
  map: woodTexture(),
  normalMap: woodNormalTexture(),
  normalScale: new Vector2(0.35, 0.35),
  roughness: 0.9,
})
const cardboard = new MeshStandardMaterial({
  map: cardboardTexture(),
  normalMap: cardboardNormalTexture(),
  normalScale: new Vector2(0.35, 0.35),
  roughnessMap: cardboardRoughnessTexture(),
  roughness: 1,
})
const film = new MeshPhysicalMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.16,
  roughness: 0.08,
  clearcoat: 1,
  reflectivity: 0.9,
  depthWrite: false,
})

const palletGeometry = merge(WOOD_PIECES.map(({ size, at }) => box(size, at)))
const cartonGeometry = roundedBox([CARTON.size - 0.012, CARTON.height - 0.006, CARTON.size - 0.012], 0.008, [0, 0, 0], undefined, 1)
const crushedGeometry = crush(new BoxGeometry(CARTON.size - 0.012, CARTON.height, CARTON.size - 0.012, 8, 6, 8))
const unitBox = new BoxGeometry(1, 1, 1)

/** Caved-in top, bulging sides and a stove-in corner. */
function crush(geometry: BufferGeometry) {
  const at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i) / CARTON.size, at.getY(i) / CARTON.height, at.getZ(i) / CARTON.size]
    const top = y + 0.5
    const sag = (0.25 - x * x) * (0.25 - z * z) * 16 * 0.16
    const corner = Math.max(0, x + z - 0.45) * 0.55
    const folds = Math.sin(y * 19 + x * 5) * 0.012 + Math.sin(x * 23 - z * 17) * 0.008
    const bulge = 1 + 0.1 * Math.cos(y * Math.PI) + folds
    at.setXYZ(
      i,
      x * CARTON.size * (bulge - corner * 0.3) + top * 0.012,
      (y * CRUSHED_HEIGHT - top * (sag + corner) * 0.6 + folds * top) * CARTON.height,
      z * CARTON.size * (bulge - corner * 0.3),
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

const HIDDEN = new Matrix4().makeScale(0, 0, 0)
/** Real pallets drawn at once, with their cartons one by one */
const MAX_LIVE = 520
const MAX_CRUSHED = 1500
const CARTONS_PER_PALLET = 4 * cartonsPerLayer
/** Enough for every timber of about ten destroyed pallets. */
const MAX_TIMBERS = 400

const pose = new Matrix4()
const local = new Matrix4()
const scale = new Vector3()

export function Loads({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const system = useRef<LoadSystem | null>(null)
  const pallets = useRef<InstancedMesh>(null)
  const films = useRef<InstancedMesh>(null)
  const cartons = useRef<InstancedMesh>(null)
  const crushed = useRef<InstancedMesh>(null)
  const timbers = useRef<InstancedMesh>(null)
  const far = useRef<Group>(null)
  /** Which pallet is drawn by which instances */
  const slots = useRef<(PalletUnit | null)[]>([])
  /** Pallets already drawn where they sleep: nothing to do until they wake up */
  const settled = useRef<(PalletUnit | null | undefined)[]>([])

  useEffect(() => {
    const loads = new LoadSystem(rapier, world, PALLETS)
    const stock = new FarStock(loads.stored, wood, cardboard)
    const farGroup = far.current
    farGroup?.add(stock.group)
    slots.current = []
    settled.current = []
    loads.onLive = (unit, live) => {
      stock.show(unit.stored, !live)
      const slot = slots.current.indexOf(live ? null : unit)
      if (slot >= 0) slots.current[slot] = live ? unit : null
      else if (live) slots.current.push(unit)
    }
    const [x, , z] = START[useGameStore.getState().place]
    loads.stream(x, z, Infinity)
    loads.onEvent = (event, unit) => {
      useGameStore.getState().reportLoss(unit.config.id, event)
      playKnock('crack', event === 'pallet-broken' ? 1 : 0.4)
    }
    loads.onKnock = (speed, mass, kind) => playKnock(kind, (speed / 6) * Math.min(1, Math.sqrt(mass / 100)))
    system.current = loads
    const rig = rigRef.current
    rig.loads = loads
    return () => {
      rig.loads = null
      system.current = null
      farGroup?.remove(stock.group)
      stock.dispose()
      loads.dispose()
    }
  }, [rapier, world, rigRef])

  useLayoutEffect(() => {
    for (const mesh of [pallets, films, cartons, crushed, timbers]) {
      mesh.current?.instanceMatrix.setUsage(DynamicDrawUsage)
      if (mesh.current) mesh.current.frustumCulled = false
    }
  }, [])

  useAfterPhysicsStep((w) => system.current?.step(w.timestep, useGameStore.getState().settings.forgiving ? TRAINING_MARGIN : 1))

  useFrame(() => {
    const loads = system.current
    if (!loads || !pallets.current || !films.current || !cartons.current || !crushed.current || !timbers.current) return
    const at = rigRef.current.vehicle?.body?.translation()
    if (at) loads.stream(at.x, at.z)
    const shown = Math.min(slots.current.length, MAX_LIVE)
    let changed = false
    // A pallet with crushed cartons is never settled, so they are all counted again each time.
    let flat = 0
    for (let i = 0; i < shown; i++) {
      const unit = slots.current[i]
      if (settled.current[i] === unit && (unit === null || unit.body.isSleeping())) continue
      changed = true
      const still = unit === null || (unit.sound && (unit.goods !== null || unit.cartons.length === 0) && unit.body.isSleeping())
      settled.current[i] = still ? unit : undefined
      for (let k = unit ? unit.cartons.length : 0; k < CARTONS_PER_PALLET; k++) {
        cartons.current.setMatrixAt(i * CARTONS_PER_PALLET + k, HIDDEN)
      }
      if (!unit) {
        pallets.current.setMatrixAt(i, HIDDEN)
        films.current.setMatrixAt(i, HIDDEN)
        continue
      }
      let c = i * CARTONS_PER_PALLET
      bodyPose(unit.body, pose)
      pallets.current.setMatrixAt(i, unit.sound ? pose : HIDDEN)
      const height = goodsHeight(unit.config)
      local.makeTranslation(0, PALLET.height + height / 2, 0).scale(scale.set(0.8, height + 0.01, 1.2)).premultiply(pose)
      films.current.setMatrixAt(i, unit.goods ? local : HIDDEN)
      for (const carton of unit.cartons) {
        if (carton.loose) bodyPose(carton.loose.body, local)
        else local.makeTranslation(...carton.at).premultiply(pose)
        // A quarter or half turn, so that dents do not all look the same way.
        if (carton.crushed) local.multiply(turn.makeRotationY(Math.floor(carton.seed * 4) * (Math.PI / 2)))
        cartons.current.setMatrixAt(c, carton.crushed ? HIDDEN : local)
        if (carton.crushed && flat < MAX_CRUSHED) crushed.current.setMatrixAt(flat++, local)
        c++
      }
    }
    pallets.current.count = films.current.count = shown
    cartons.current.count = shown * CARTONS_PER_PALLET
    crushed.current.count = flat
    let t = 0
    for (const { body, pieces } of loads.timbers) {
      bodyPose(body, pose)
      for (const { at, size } of pieces) {
        if (t >= MAX_TIMBERS) break
        // The wood grain runs along the texture's X, boards along their longest side.
        local.makeTranslation(...at).scale(scale.set(...size)).premultiply(pose)
        timbers.current.setMatrixAt(t++, local)
      }
    }
    timbers.current.count = t
    timbers.current.instanceMatrix.needsUpdate = t > 0
    if (changed) for (const mesh of [pallets, films, cartons, crushed]) mesh.current!.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <group ref={far} />
      <instancedMesh ref={pallets} args={[palletGeometry, wood, MAX_LIVE]} castShadow receiveShadow />
      <instancedMesh ref={cartons} args={[cartonGeometry, cardboard, MAX_LIVE * CARTONS_PER_PALLET]} castShadow receiveShadow />
      <instancedMesh ref={crushed} args={[crushedGeometry, cardboard, MAX_CRUSHED]} castShadow receiveShadow />
      <instancedMesh ref={timbers} args={[unitBox, wood, MAX_TIMBERS]} castShadow receiveShadow />
      <instancedMesh ref={films} args={[unitBox, film, MAX_LIVE]} />
    </>
  )
}
const turn = new Matrix4()
