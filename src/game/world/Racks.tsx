import { useEffect, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useAfterPhysicsStep, useRapier } from '@react-three/rapier'
import { Matrix4, MeshStandardMaterial, type InstancedMesh } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { box, cylinder, merge } from '../engine/geometry'
import { playKnock } from '../engine/sounds'
import type { TruckRig } from '../vehicle/truckRig'
import { bodyPose } from './LoadSystem'
import { POST_DEPTH, POST_Z, RACK_LIMITS, RackSystem, TRAINING_RACK_LIMITS } from './RackSystem'
import { BAY_PITCH, RACK, RACKS, slotPose, TARGET_SLOT } from './rackSpec'

const { uprightWidth, uprightHeight, depth, beamHeight, beamDepth, bayWidth } = RACK

const blue = new MeshStandardMaterial({ color: '#1f4f8f', roughness: 0.5, metalness: 0.3 })
const orange = new MeshStandardMaterial({ color: '#e8762c', roughness: 0.5, metalness: 0.2 })
const galvanised = new MeshStandardMaterial({ color: '#9ba1a6', roughness: 0.45, metalness: 0.7 })
const yellow = new MeshStandardMaterial({ color: '#e8b413', roughness: 0.6 })
const green = new MeshStandardMaterial({ color: '#2f9e57', emissive: '#1d8a45', emissiveIntensity: 0.6, roughness: 0.6 })

/** Open channel with two rows of punched slots, and its foot plate. */
const postGeometry = merge([
  box([uprightWidth, uprightHeight, 0.006], [0, uprightHeight / 2, POST_DEPTH / 2 - 0.003]),
  box([0.006, uprightHeight, POST_DEPTH], [uprightWidth / 2 - 0.003, uprightHeight / 2, 0]),
  box([0.006, uprightHeight, POST_DEPTH], [-uprightWidth / 2 + 0.003, uprightHeight / 2, 0]),
  box([0.14, 0.008, 0.13], [0, 0.004, 0]),
])
/** Same post after a hard knock: stove in below the first beam. */
const bentGeometry = (() => {
  const g = merge([
    ...Array.from({ length: 40 }, (_, i) => {
      const h = uprightHeight / 40
      return box([uprightWidth, h * 1.02, POST_DEPTH], [0, (i + 0.5) * h, 0])
    }),
    box([0.14, 0.008, 0.13], [0, 0.004, 0]),
  ])
  const at = g.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const t = Math.min(1, at.getY(i) / 1.2)
    const dent = Math.sin(t * Math.PI) ** 2 * 0.085
    at.setZ(i, at.getZ(i) - dent)
    at.setX(i, at.getX(i) * (1 + dent * 2.5))
  }
  g.computeVertexNormals()
  return g
})()
const slotsGeometry = merge(
  Array.from({ length: Math.floor(uprightHeight / 0.1) - 1 }, (_, i) =>
    [-0.025, 0.025].map((x) => box([0.012, 0.04, 0.002], [x, 0.1 + i * 0.1, POST_DEPTH / 2 + 0.0005])),
  ).flat(),
)
const slotMaterial = new MeshStandardMaterial({ color: '#0c1522', roughness: 1 })

const beamGeometry = merge([
  box([bayWidth, beamHeight, beamDepth], [0, 0, 0]),
  // Hooked end plates
  ...[1, -1].map((e) => box([0.008, 0.2, 0.06], [e * (bayWidth / 2 - 0.004), -0.035, 0])),
])
const braceGeometry = merge(
  Array.from({ length: 6 }, (_, i) => {
    const run = 2 * POST_Z - POST_DEPTH
    const rise = 0.6
    return box([0.03, 0.03, Math.hypot(run, rise)], [0, 0.45 + i * rise, 0], [Math.atan2(rise, run) * (i % 2 ? 1 : -1), 0, 0])
  }),
)
const guardGeometry = merge([
  ...[0.14, 0.34].map((y) => box([0.05, 0.12, depth + 0.16], [0, y, 0])),
  ...[1, -1].map((s) => cylinder(0.05, 0.46, [0, 0.23, s * (depth / 2 + 0.08)])),
])

const FRAMES = RACKS.reduce((n, r) => n + r.bays + 1, 0)
const BEAMS = RACKS.reduce((n, r) => n + r.bays * (RACK.levels.length - 1) * 2, 0)
/** Pallets this close to a falling rack must wake up and notice. */
const WAKE_RADIUS = 6

const HIDDEN = new Matrix4().makeScale(0, 0, 0)
/** Posts face outwards: front, then rear. */
const POST_LOCAL = [
  new Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -POST_Z),
  new Matrix4().makeTranslation(0, 0, POST_Z),
]
const pose = new Matrix4()
const local = new Matrix4()

/** Pallet racking and its end guards. */
export function Racks({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const system = useRef<RackSystem | null>(null)
  const posts = useRef<InstancedMesh>(null)
  const slots = useRef<InstancedMesh>(null)
  const bent = useRef<InstancedMesh>(null)
  const braces = useRef<InstancedMesh>(null)
  const beams = useRef<InstancedMesh>(null)

  useEffect(() => {
    const racks = new RackSystem(rapier, world)
    racks.onEvent = (event, impulse) => {
      playKnock('steel', Math.min(1, impulse / 6000))
      useGameStore.getState().reportRackHit(event)
      if (event !== 'rack-collapsed') return
      const at = rigRef.current.vehicle?.body.translation()
      if (!at) return
      for (const { body } of rigRef.current.loads?.units ?? []) {
        const { x, z } = body.translation()
        if (Math.hypot(x - at.x, z - at.z) < WAKE_RADIUS) body.wakeUp()
      }
    }
    system.current = racks
    return () => {
      system.current = null
      racks.dispose()
    }
  }, [rapier, world, rigRef])

  useAfterPhysicsStep((w) => {
    const body = rigRef.current.vehicle?.body
    if (body) system.current?.step(body, w.timestep, useGameStore.getState().settings.forgiving ? TRAINING_RACK_LIMITS : RACK_LIMITS)
  })

  useFrame(() => {
    const racks = system.current
    const [post, slot, dented, brace, beam] = [posts, slots, bent, braces, beams].map((m) => m.current)
    if (!racks || !post || !slot || !dented || !brace || !beam) return
    racks.frames.forEach((frame, f) => {
      brace.setMatrixAt(f, bodyPose(frame.body, pose))
      POST_LOCAL.forEach((offset, side) => {
        const i = f * 2 + side
        local.multiplyMatrices(pose, offset)
        post.setMatrixAt(i, frame.bent[side] ? HIDDEN : local)
        slot.setMatrixAt(i, frame.bent[side] ? HIDDEN : local)
        dented.setMatrixAt(i, frame.bent[side] ? local : HIDDEN)
      })
    })
    racks.beams.forEach(({ body }, i) => beam.setMatrixAt(i, bodyPose(body, pose)))
    for (const mesh of [post, slot, dented, brace, beam]) mesh.instanceMatrix.needsUpdate = true
  })

  const target = slotPose(TARGET_SLOT.rack, TARGET_SLOT.bay, TARGET_SLOT.level, TARGET_SLOT.place)
  return (
    <>
      {RACKS.map((rack) => (
        <RigidBody
          key={rack.id}
          type="fixed"
          colliders={false}
          position={[rack.position[0], 0, rack.position[1]]}
          rotation={[0, (rack.quarterTurns * Math.PI) / 2, 0]}
        >
          {[1, -1].map((s) => (
            <group key={s} position={[s * ((rack.bays * BAY_PITCH) / 2 + 0.14), 0, 0]}>
              <CuboidCollider args={[0.03, 0.2, depth / 2 + 0.1]} position={[0, 0.2, 0]} collisionGroups={GROUPS.structure} />
              <mesh geometry={guardGeometry} material={yellow} castShadow receiveShadow />
            </group>
          ))}
        </RigidBody>
      ))}
      <instancedMesh ref={posts} args={[postGeometry, blue, FRAMES * 2]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={slots} args={[slotsGeometry, slotMaterial, FRAMES * 2]} frustumCulled={false} />
      <instancedMesh ref={bent} args={[bentGeometry, blue, FRAMES * 2]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={braces} args={[braceGeometry, galvanised, FRAMES]} frustumCulled={false} castShadow />
      <instancedMesh ref={beams} args={[beamGeometry, orange, BEAMS]} frustumCulled={false} castShadow receiveShadow />
      {/* Place to fill: a green label on the front beam */}
      <mesh material={green} position={[target.position[0], target.position[1] - beamHeight / 2, target.position[2] - depth / 2 - 0.004]}>
        <boxGeometry args={[0.8, 0.08, 0.006]} />
      </mesh>
    </>
  )
}
