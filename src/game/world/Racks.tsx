import { useEffect, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useAfterPhysicsStep, useRapier } from '@react-three/rapier'
import { InstancedMesh, Matrix4, MeshStandardMaterial, type BufferGeometry, type Group, type Material } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { GROUPS } from '../engine/collisionGroups'
import { box, cylinder, merge } from '../engine/geometry'
import { playKnock } from '../engine/sounds'
import { postTexture } from '../engine/textures'
import type { TruckRig } from '../vehicle/truckRig'
import { bodyPose } from './LoadSystem'
import { POST_DEPTH, POST_Z, RACK_LIMITS, RackSystem, TRAINING_RACK_LIMITS, type RackBeam, type RackFrame } from './RackSystem'
import { BAY_PITCH, RACK, RACKS, slotPose, TARGET_SLOT, toWorld } from './rackSpec'

const { uprightWidth, uprightHeight, depth, beamHeight, beamDepth, bayWidth } = RACK

const blue = new MeshStandardMaterial({ color: '#1f4f8f', roughness: 0.5, metalness: 0.3 })
const punchedBlue = new MeshStandardMaterial({ map: postTexture(), roughness: 0.5, metalness: 0.3 })
const orange = new MeshStandardMaterial({ color: '#e8762c', roughness: 0.5, metalness: 0.2 })
const galvanised = new MeshStandardMaterial({ color: '#9ba1a6', roughness: 0.45, metalness: 0.7 })
const yellow = new MeshStandardMaterial({ color: '#e8b413', roughness: 0.6 })
const green = new MeshStandardMaterial({ color: '#2f9e57', emissive: '#1d8a45', emissiveIntensity: 0.6, roughness: 0.6 })

/** Repeats the picture of the slots every 10 cm. The other parts only use its plain corner. */
function punched(geometry: BufferGeometry) {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * uprightHeight) / 0.1)
  return geometry
}

/** Open channel with two rows of punched slots, and its foot plate. */
const postGeometry = merge([
  punched(box([uprightWidth, uprightHeight, 0.006], [0, uprightHeight / 2, POST_DEPTH / 2 - 0.003])),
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
const beamGeometry = merge([
  box([bayWidth, beamHeight, beamDepth], [0, 0, 0]),
  // Hooked end plates
  ...[1, -1].map((e) => box([0.008, 0.2, 0.06], [e * (bayWidth / 2 - 0.004), -0.035, 0])),
])
const braceGeometry = merge(
  Array.from({ length: Math.floor((uprightHeight - 0.6) / 0.6) }, (_, i) => {
    const run = 2 * POST_Z - POST_DEPTH
    const rise = 0.6
    return box([0.03, 0.03, Math.hypot(run, rise)], [0, 0.45 + i * rise, 0], [Math.atan2(rise, run) * (i % 2 ? 1 : -1), 0, 0])
  }),
)
const guardGeometry = merge([
  ...[0.14, 0.34].map((y) => box([0.05, 0.12, depth + 0.16], [0, y, 0])),
  ...[1, -1].map((s) => cylinder(0.05, 0.46, [0, 0.23, s * (depth / 2 + 0.08)])),
])

/** Posts that can be shown bent at once */
const MAX_BENT = 64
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

/** One mesh per rack and per kind of part, so that the racks out of sight are skipped. */
class RackDrawing {
  private readonly rows = RACKS.map((rack) => {
    const make = (geometry: BufferGeometry, material: Material, count: number) => {
      const mesh = new InstancedMesh(geometry, material, count)
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    }
    return {
      rack,
      posts: make(postGeometry, punchedBlue, (rack.bays + 1) * 2),
      braces: make(braceGeometry, galvanised, rack.bays + 1),
      beams: make(beamGeometry, orange, rack.bays * (RACK.levels.length - 1) * 2),
    }
  })
  private readonly dented = new InstancedMesh(bentGeometry, blue, MAX_BENT)
  private readonly system: RackSystem
  private readonly group: Group

  constructor(system: RackSystem, group: Group) {
    this.system = system
    this.group = group
    this.dented.frustumCulled = false
    this.dented.castShadow = true
    group.add(this.dented, ...this.rows.flatMap(({ posts, braces, beams }) => [posts, braces, beams]))
    for (const frame of system.frames) this.drawFrame(frame)
    for (const row of this.rows) row.beams.count = 0
    for (const beam of system.beams) {
      this.drawBeam(beam)
      const row = this.row(beam)
      row.beams.count = Math.max(row.beams.count, beam.slot + 1)
    }
    for (const { posts, braces, beams } of this.rows) for (const mesh of [posts, braces, beams]) mesh.computeBoundingSphere()
  }

  private row(part: RackFrame | RackBeam) {
    return this.rows[RACKS.indexOf(part.rack)]
  }

  private drawFrame(frame: RackFrame) {
    const { posts, braces } = this.row(frame)
    braces.setMatrixAt(frame.index, bodyPose(frame.body, pose))
    POST_LOCAL.forEach((offset, side) =>
      posts.setMatrixAt(frame.index * 2 + side, frame.bent[side] ? HIDDEN : local.multiplyMatrices(pose, offset)),
    )
    posts.instanceMatrix.needsUpdate = braces.instanceMatrix.needsUpdate = true
  }

  private drawBeam(beam: RackBeam) {
    const { beams } = this.row(beam)
    beams.setMatrixAt(beam.slot, bodyPose(beam.body, pose))
    beams.instanceMatrix.needsUpdate = true
  }

  /** Only what has been damaged is drawn again. */
  update() {
    let bent = 0
    for (const part of this.system.damaged) {
      if ('slot' in part) {
        this.drawBeam(part)
        continue
      }
      this.drawFrame(part)
      part.bent.forEach((is, side) => {
        if (is && bent < MAX_BENT) this.dented.setMatrixAt(bent++, local.multiplyMatrices(bodyPose(part.body, pose), POST_LOCAL[side]))
      })
    }
    this.dented.count = bent
    this.dented.instanceMatrix.needsUpdate = true
  }

  dispose() {
    for (const mesh of [this.dented, ...this.rows.flatMap(({ posts, braces, beams }) => [posts, braces, beams])]) {
      this.group.remove(mesh)
      mesh.dispose()
    }
  }
}

const GUARDS = RACKS.flatMap((rack) =>
  [1, -1].map((side) => {
    const [x, z] = toWorld(rack, side * ((rack.bays * BAY_PITCH) / 2 + 0.14), 0)
    return { x, z, turn: (rack.quarterTurns * Math.PI) / 2 }
  }),
)

/** Pallet racking and its end guards. */
export function Racks({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { rapier, world } = useRapier()
  const system = useRef<RackSystem | null>(null)
  const drawing = useRef<RackDrawing | null>(null)
  const parts = useRef<Group>(null)
  const guards = useRef<InstancedMesh>(null)

  useEffect(() => {
    const racks = new RackSystem(rapier, world)
    if (parts.current) drawing.current = new RackDrawing(racks, parts.current)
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
      drawing.current?.dispose()
      drawing.current = null
      racks.dispose()
    }
  }, [rapier, world, rigRef])

  useEffect(() => {
    GUARDS.forEach(({ x, z, turn }, i) => guards.current?.setMatrixAt(i, local.makeRotationY(turn).setPosition(x, 0, z)))
    if (guards.current) guards.current.instanceMatrix.needsUpdate = true
  }, [])

  useAfterPhysicsStep((w) => {
    const body = rigRef.current.vehicle?.body
    if (body) system.current?.step(body, w.timestep, useGameStore.getState().settings.forgiving ? TRAINING_RACK_LIMITS : RACK_LIMITS)
  })

  useFrame(() => {
    if (system.current?.damaged.size) drawing.current?.update()
  })

  const target = slotPose(TARGET_SLOT.rack, TARGET_SLOT.bay, TARGET_SLOT.level, TARGET_SLOT.place)
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {GUARDS.map(({ x, z, turn }) => (
          <CuboidCollider
            key={`${x},${z}`}
            args={[0.03, 0.2, depth / 2 + 0.1]}
            position={[x, 0.2, z]}
            rotation={[0, turn, 0]}
            collisionGroups={GROUPS.structure}
          />
        ))}
      </RigidBody>
      <group ref={parts} />
      <instancedMesh ref={guards} args={[guardGeometry, yellow, GUARDS.length]} frustumCulled={false} castShadow receiveShadow />
      {/* Place to fill: a green label on the front beam */}
      <mesh material={green} position={[target.position[0], target.position[1] - beamHeight / 2, target.position[2] - depth / 2 - 0.004]}>
        <boxGeometry args={[0.8, 0.08, 0.006]} />
      </mesh>
    </>
  )
}
