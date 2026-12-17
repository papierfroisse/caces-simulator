import { useEffect, useMemo } from 'react'
import { box, cylinder, merge } from '../engine/geometry'
import { signTexture } from '../engine/textures'
import { AISLES, aisleX, DOCKS, HALL, HALL_HEIGHT, SCHOOL, ZONES } from './layout'
import { BAY_PITCH } from './rackSpec'

/** Lights hang over the aisles, and over the training strip */
const LIGHT_ROWS = [SCHOOL.x, ...Array.from({ length: AISLES.count }, (_, i) => aisleX(i))]
const LIGHT_PITCH = 8
const TRUSS_PITCH = 10
/** Edges of an aisle, from its middle */
const LANE_EDGE = 1.85
const ROW_LENGTH = AISLES.bays * BAY_PITCH
const ROW_END = ROW_LENGTH / 2

/** Painted edges of the aisles and of the area in front of the training rack. */
const LINES: { x: number; z: number; width: number; length: number }[] = [
  ...Array.from({ length: AISLES.count }, (_, i) =>
    [-1, 1].map((s) => ({ x: aisleX(i) + s * LANE_EDGE, z: AISLES.centreZ, width: 0.1, length: ROW_LENGTH })),
  ).flat(),
  { x: SCHOOL.x, z: 11.6, width: 11, length: 0.1 },
]

interface SignConfig {
  title: string
  subtitle: string
  color: string
  position: readonly [number, number, number]
}

const BLUE = '#1f5fa8'
const SIGNS: readonly SignConfig[] = [
  ...Array.from({ length: AISLES.count }, (_, i) =>
    [-1, 1].map((end): SignConfig => ({
      title: `ALLÉE ${i + 1}`,
      subtitle: 'Picking sol et niv. 1, réserve au-dessus',
      color: BLUE,
      position: [aisleX(i), 5, AISLES.centreZ + end * (ROW_END + 0.6)],
    })),
  ).flat(),
  ...ZONES.map(({ title, subtitle, color, x, z, length }): SignConfig => ({ title, subtitle, color, position: [x, 4.6, z - length / 2] })),
  ...DOCKS.map(({ x, trailer }, i): SignConfig => ({
    title: `QUAI ${i + 1}`,
    subtitle: trailer ? 'Camion à quai' : 'Fermé',
    color: trailer ? '#2e7d32' : '#5b6672',
    position: [x, 3.9, -HALL.length / 2 + 0.3],
  })),
  ...[aisleX(0), aisleX(10), aisleX(19)].flatMap((x) =>
    [-1, 1].map((end): SignConfig => ({
      title: 'KLAXONNER',
      subtitle: 'à chaque croisement',
      color: '#b3261e',
      position: [x - AISLES.pitch / 2, 4.2, AISLES.centreZ + end * (ROW_END + 1.2)],
    })),
  ),
  { title: 'EXERCICE', subtitle: 'Niveaux 0 à 4', color: BLUE, position: [SCHOOL.x, 7.6, 13.4] },
]
const SIGN = { width: 2.4, height: 0.75 }

/** Two-sided sign hung from the ceiling, readable from both ends of the lane. */
function Sign({ title, subtitle, color, position: [x, y, z] }: SignConfig) {
  const texture = useMemo(() => signTexture(title, subtitle, color), [title, subtitle, color])
  const cord = HALL_HEIGHT - y - SIGN.height / 2
  const frame = useMemo(
    () =>
      merge([
        box([SIGN.width + 0.04, SIGN.height + 0.04, 0.03], [0, 0, 0]),
        ...[-1, 1].map((s) => cylinder(0.008, cord, [s * SIGN.width * 0.4, (SIGN.height + cord) / 2, 0], undefined, 6)),
      ]),
    [cord],
  )
  useEffect(
    () => () => {
      texture.dispose()
      frame.dispose()
    },
    [texture, frame],
  )
  return (
    <group position={[x, y, z]}>
      <mesh geometry={frame}>
        <meshStandardMaterial color="#8d9499" roughness={0.5} metalness={0.6} />
      </mesh>
      {[0, Math.PI].map((turn) => (
        <mesh key={turn} rotation-y={turn} position-z={turn ? -0.017 : 0.017}>
          <planeGeometry args={[SIGN.width, SIGN.height]} />
          <meshStandardMaterial map={texture} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/** Tall vertical night-time windows mounted along the east (+X) and west (-X) end walls. */
const WINDOW_Z = [-30, -20, -10, 0, 10, 20, 30] as const
const WINDOW = { width: 2.4, height: 6.2, centerY: 5.5, frame: 0.08, mullion: 0.045 } as const

/** What the hall carries besides racks: roof, lights, end-wall windows, lane markings and signs. Purely visual. */
export function Fittings() {
  const { lamps, housings, steel, lines, windowGlass, windowMullions, yardLights } = useMemo(() => {
    const along = (pitch: number) =>
      Array.from({ length: Math.floor(HALL.length / pitch) }, (_, i) => (i + 0.5) * pitch - HALL.length / 2)
    const spots = LIGHT_ROWS.flatMap((x) => along(LIGHT_PITCH).map((z) => [x, z] as const))

    const wallInnerX = HALL.width / 2 - 0.2
    const glassParts = []
    const mullionParts = []
    const yardLightParts = []

    for (const side of [-1, 1] as const) {
      const gx = side * (wallInnerX - 0.02)
      const mx = side * (wallInnerX - 0.05)
      const lx = side * (wallInnerX - 0.036)

      for (let i = 0; i < WINDOW_Z.length; i++) {
        const z = WINDOW_Z[i]
        const { width, height, centerY, frame, mullion } = WINDOW
        const bottom = centerY - height / 2
        const top = centerY + height / 2

        // Dark midnight glass pane
        glassParts.push(box([0.02, height, width], [gx, centerY, z]))

        // Outer light-steel frame (top, bottom, left, right)
        mullionParts.push(
          box([0.06, frame, width + frame * 2], [mx, top + frame / 2, z]),
          box([0.06, frame, width + frame * 2], [mx, bottom - frame / 2, z]),
          box([0.06, height, frame], [mx, centerY, z - width / 2 - frame / 2]),
          box([0.06, height, frame], [mx, centerY, z + width / 2 + frame / 2]),
        )

        // Vertical center mullion + 3 horizontal transoms (2x4 industrial glazing)
        mullionParts.push(box([0.05, height, mullion], [mx, centerY, z]))
        for (const frac of [0.25, 0.5, 0.75]) {
          mullionParts.push(box([0.05, mullion, width], [mx, bottom + height * frac, z]))
        }

        // Faint distant exterior yard lights visible through the lower/mid panes
        const seed = i + (side > 0 ? 7 : 0)
        const lightY1 = bottom + 0.9 + (seed % 3) * 0.45
        const lightZ1 = z + (seed % 2 === 0 ? -0.55 : 0.48)
        yardLightParts.push(box([0.012, 0.09, 0.14], [lx, lightY1, lightZ1]))
        if (seed % 2 === 0) {
          yardLightParts.push(box([0.012, 0.06, 0.09], [lx, bottom + 2.3 + (seed % 2) * 0.3, z - 0.35]))
        }
      }
    }

    return {
      lamps: merge(spots.map(([x, z]) => box([0.36, 0.02, 1.3], [x, HALL_HEIGHT - 0.92, z]))),
      housings: merge(spots.map(([x, z]) => box([0.44, 0.1, 1.4], [x, HALL_HEIGHT - 0.85, z]))),
      steel: merge(
        along(TRUSS_PITCH).flatMap((z) => [
          box([HALL.width, 0.14, 0.2], [0, HALL_HEIGHT - 0.07, z]),
          box([HALL.width, 0.1, 0.16], [0, HALL_HEIGHT - 0.7, z]),
          ...Array.from({ length: HALL.width / 2 }, (_, i) =>
            box([0.05, 1.15, 0.05], [i * 2 + 1 - HALL.width / 2, HALL_HEIGHT - 0.4, z], [0, 0, i % 2 ? 1.05 : -1.05]),
          ),
        ]),
      ),
      lines: merge(LINES.map(({ x, z, width, length }) => box([width, 0.002, length], [x, 0.002, z]))),
      windowGlass: merge(glassParts),
      windowMullions: merge(mullionParts),
      yardLights: merge(yardLightParts),
    }
  }, [])
  return (
    <>
      <mesh rotation-x={Math.PI / 2} position-y={HALL_HEIGHT}>
        <planeGeometry args={[HALL.width, HALL.length]} />
        <meshStandardMaterial color="#3a4148" roughness={0.95} />
      </mesh>
      <mesh geometry={steel}>
        <meshStandardMaterial color="#4b535b" roughness={0.48} metalness={0.55} />
      </mesh>
      <mesh geometry={housings}>
        <meshStandardMaterial color="#3c434a" roughness={0.55} metalness={0.35} />
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial color="#f5fbff" toneMapped={false} />
      </mesh>
      <mesh geometry={windowGlass}>
        <meshStandardMaterial color="#0b121c" roughness={0.08} metalness={0.85} />
      </mesh>
      <mesh geometry={windowMullions}>
        <meshStandardMaterial color="#707982" roughness={0.42} metalness={0.55} />
      </mesh>
      <mesh geometry={yardLights}>
        <meshBasicMaterial color="#c9b48a" />
      </mesh>
      <mesh geometry={lines} receiveShadow>
        <meshStandardMaterial color="#e0b020" roughness={0.7} />
      </mesh>
      {SIGNS.map((sign) => (
        <Sign key={sign.position.join()} {...sign} />
      ))}
    </>
  )
}
