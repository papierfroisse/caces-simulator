import { Shape, type BufferGeometry } from 'three'
import { box, cylinder, merge, mirrored, pin, roundedBox, sideProfile, tube } from '../../engine/geometry'
import { TRUCK } from '../truckSpec'

const { frontAxleZ, rearZ, width, guardHeight, frontWheel, rearWheel } = TRUCK
const half = width / 2

/** Cast counterweight: full width above the rear wheels, narrower between them. */
function counterweight(): BufferGeometry[] {
  const arch = rearWheel.radius + 0.05
  const archTop = rearWheel.radius + arch
  const s = new Shape()
  s.moveTo(rearZ + 0.06, archTop - 0.05)
  s.lineTo(-frontAxleZ - arch * 0.72, archTop - 0.05)
  s.quadraticCurveTo(-frontAxleZ - arch * 0.4, archTop + 0.02, -frontAxleZ, archTop + 0.02)
  s.absarc(-frontAxleZ, rearWheel.radius + 0.02, arch, Math.PI / 2, 0, true)
  s.lineTo(-frontAxleZ + arch, 0.2)
  s.lineTo(-0.5, 0.2)
  s.lineTo(-0.5, 0.94)
  s.quadraticCurveTo(-0.52, 1.02, -0.62, 1.03)
  s.lineTo(rearZ + 0.2, 1.03)
  s.quadraticCurveTo(rearZ + 0.05, 1.01, rearZ + 0.03, 0.86)
  s.lineTo(rearZ, 0.6)
  s.quadraticCurveTo(rearZ, archTop - 0.04, rearZ + 0.06, archTop - 0.05)
  return [sideProfile(s, width, 0.04), roundedBox([0.74, 0.42, 0.3], 0.05, [0, 0.41, rearZ + 0.16])]
}

/** Side sills, low step and front fenders. */
function frame(): BufferGeometry {
  const arch = frontWheel.radius + 0.06
  const s = new Shape()
  s.moveTo(-0.49, 0.17)
  s.lineTo(frontAxleZ - arch, 0.17)
  s.lineTo(frontAxleZ - arch, frontWheel.radius)
  s.absarc(frontAxleZ, frontWheel.radius, arch, Math.PI, Math.PI * 0.36, true)
  s.lineTo(frontAxleZ + 0.2, 0.7)
  s.lineTo(frontAxleZ - 0.2, 0.73)
  s.quadraticCurveTo(frontAxleZ - 0.33, 0.72, frontAxleZ - 0.37, 0.56)
  s.lineTo(0.22, 0.54)
  s.lineTo(-0.49, 0.54)
  s.closePath()
  return sideProfile(s, width - 0.02, 0.015)
}

/** Battery compartment, under the seat. */
const batteryHood = () => [
  roundedBox([width - 0.1, 0.36, 0.68], 0.05, [0, 0.71, -0.17]),
  roundedBox([width - 0.16, 0.07, 0.72], 0.03, [0, 0.905, -0.17]),
]

const guardCorner = { front: 0.36, rear: -0.74 }

/** Overhead guard: two bent tubes and the slanted roof bars. */
function overheadGuard(): BufferGeometry[] {
  const top = guardHeight - 0.035
  const sides = mirrored((x) =>
    tube(
      [
        [x * 0.5, 0.68, 0.93],
        [x * 0.5, 1.0, 0.85],
        [x * 0.48, 1.6, 0.63],
        [x * 0.46, top - 0.1, guardCorner.front + 0.05],
        [x * 0.46, top, guardCorner.front - 0.06],
        [x * 0.46, top, 0],
        [x * 0.46, top, guardCorner.rear + 0.1],
        [x * 0.46, top - 0.1, guardCorner.rear - 0.01],
        [x * 0.48, 1.5, -0.83],
        [x * 0.5, 1.0, -0.9],
      ],
      0.034,
      72,
    ),
  )
  const bars = Array.from({ length: 7 }, (_, i) =>
    box([0.9, 0.055, 0.016], [0, top, guardCorner.front - 0.12 - i * 0.145], [0.5, 0, 0]),
  )
  return [...sides, ...bars, pin(0.028, 0.92, [0, top, guardCorner.front - 0.05]), pin(0.028, 0.92, [0, top, guardCorner.rear + 0.08])]
}

export const buildChassis = () => ({
  paint: merge([
    ...counterweight(),
    frame(),
    ...batteryHood(),
  ]),
  darkPaint: merge([
    ...overheadGuard(),
    // Drive axle housing and underbody between the wheels
    box([0.62, 0.36, 1.9], [0, 0.34, -0.05]),
    pin(0.11, 0.66, [0, frontWheel.radius, frontAxleZ]),
    pin(0.05, 0.84, [0, rearWheel.radius, -frontAxleZ]),
    // Mast mounts
    ...mirrored((x) => box([0.06, 0.2, 0.2], [x * 0.27, 0.36, 1.0])),
  ]),
  plastic: merge([
    // Anti-slip floor and steps
    box([width - 0.12, 0.02, 0.44], [0, 0.55, 0.34]),
    ...mirrored((x) => box([0.1, 0.02, 0.36], [x * (half - 0.05), 0.555, 0.34])),
    // Recessed step on each side
    ...mirrored((x) => roundedBox([0.02, 0.15, 0.34], 0.008, [x * (half - 0.012), 0.36, 0.25])),
    // Dashboard, low so that the fork tips stay visible
    sideProfile(
      [
        [0.66, 0.55],
        [0.93, 0.7],
        [0.93, 0.98],
        [0.86, 1.06],
        [0.72, 1.0],
      ],
      0.94,
      0.015,
    ),
    roundedBox([0.24, 0.15, 0.05], 0.015, [0.3, 1.12, 0.77], [0.45, 0, 0]),
    // Steering column
    cylinder(0.035, 0.5, [0, 0.93, 0.56], [-0.6, 0, 0]),
    roundedBox([0.11, 0.09, 0.11], 0.02, [0, 1.1, 0.45], [-0.6, 0, 0]),
    // Pedals: brake (wide) and accelerator
    box([0.2, 0.09, 0.015], [0.02, 0.66, 0.62], [-0.6, 0, 0]),
    box([0.08, 0.17, 0.015], [-0.2, 0.64, 0.62], [-0.6, 0, 0]),
    // Armrest with the mini-levers, on the driver's right
    roundedBox([0.13, 0.07, 0.42], 0.025, [-0.33, 1.17, -0.02]),
    cylinder(0.03, 0.26, [-0.33, 1.03, -0.14]),
    // Rear vents and bumper strip
    ...Array.from({ length: 5 }, (_, i) => box([0.5, 0.018, 0.02], [0, 0.62 + i * 0.045, rearZ + 0.012], [0.1, 0, 0])),
    // Mirrors
    ...mirrored((x) => [
      tube([[x * 0.49, 1.75, 0.58], [x * 0.58, 1.8, 0.64], [x * 0.64, 1.78, 0.66]], 0.009, 10),
      roundedBox([0.13, 0.2, 0.03], 0.012, [x * 0.66, 1.72, 0.66], [0, x * 0.25, 0]),
    ]),
    // Light housings
    ...mirrored((x) => roundedBox([0.13, 0.13, 0.09], 0.02, [x * 0.5, 1.98, 0.47])),
    ...mirrored((x) => roundedBox([0.07, 0.24, 0.05], 0.012, [x * 0.5, 1.3, -0.885])),
    cylinder(0.05, 0.03, [0.3, guardHeight + 0.01, -0.5]),
  ]),
  seat: merge([
    roundedBox([0.48, 0.13, 0.48], 0.05, [0, 1.0, -0.2], [-0.06, 0, 0]),
    roundedBox([0.46, 0.56, 0.12], 0.05, [0, 1.32, -0.46], [-0.16, 0, 0]),
    // Side wings of the restraint seat
    ...mirrored((x) => roundedBox([0.07, 0.4, 0.2], 0.03, [x * 0.235, 1.36, -0.4], [-0.16, 0, 0])),
    ...mirrored((x) => roundedBox([0.07, 0.09, 0.42], 0.03, [x * 0.235, 1.05, -0.2])),
  ]),
  belt: merge([
    box([0.05, 0.012, 0.16], [0.16, 1.085, -0.33], [0.2, 0, 0.1]),
    roundedBox([0.05, 0.09, 0.03], 0.01, [-0.24, 1.1, -0.36]),
  ]),
  seam: merge([
    ...mirrored((x) => [
      box([0.004, 0.008, 0.6], [x * (half - 0.049), 0.865, -0.17]),
      box([0.004, 0.3, 0.008], [x * (half - 0.049), 0.71, 0.1]),
      box([0.004, 0.02, 0.12], [x * (half - 0.049), 0.79, -0.05]),
    ]),
  ]),
  steel: merge([
    // Tow pin
    box([0.2, 0.15, 0.06], [0, 0.4, rearZ - 0.01]),
    cylinder(0.018, 0.24, [0, 0.42, rearZ - 0.025]),
    // Tilt cylinders, chassis side
    ...mirrored((x) => cylinder(0.04, 0.26, [x * 0.25, 0.63, 0.83], [Math.PI / 2 - 0.12, 0, 0])),
  ]),
  chrome: merge([
    ...mirrored((x) => cylinder(0.019, 0.22, [x * 0.25, 0.66, 1.0], [Math.PI / 2 - 0.12, 0, 0])),
    // Mirror glass, facing the driver
    ...mirrored((x) => box([0.112, 0.18, 0.004], [x * 0.656, 1.72, 0.643], [0, x * 0.25, 0])),
    // Grab handle on the left post
    tube([[0.5, 1.25, 0.77], [0.46, 1.3, 0.69], [0.45, 1.5, 0.62], [0.49, 1.56, 0.65]], 0.011, 20),
  ]),
  headlight: merge(mirrored((x) => cylinder(0.05, 0.012, [x * 0.5, 1.98, 0.519], [Math.PI / 2, 0, 0]))),
  rearLight: merge(mirrored((x) => box([0.052, 0.2, 0.01], [x * 0.5, 1.3, -0.914]))),
  beacon: cylinder(0.045, 0.09, [0.3, guardHeight + 0.07, -0.5]),
})

/** Steering wheel, axis along Y, with its knob on the left. */
export const buildSteeringWheel = () => {
  const ring: [number, number, number][] = Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2
    return [Math.cos(a) * 0.155, 0, Math.sin(a) * 0.155]
  })
  return merge([
    tube(ring, 0.013, 48),
    ...[0.5, 2.6, 4.7].map((a) => box([0.15, 0.01, 0.028], [Math.cos(a) * 0.075, -0.005, -Math.sin(a) * 0.075], [0, a, 0])),
    cylinder(0.045, 0.03, [0, -0.005, 0]),
    cylinder(0.02, 0.05, [0.15, 0.035, 0.02]),
  ])
}

/** One mini-lever, pivoting at its base. */
export const buildMiniLever = () => merge([cylinder(0.005, 0.05, [0, 0.025, 0]), roundedBox([0.02, 0.03, 0.02], 0.008, [0, 0.055, 0])])
