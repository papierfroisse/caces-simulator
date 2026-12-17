import { LatheGeometry, Vector2 } from 'three'
import { box, merge, pin } from '../../engine/geometry'

/** Where the chunk is missing on a damaged tyre: lathe angle of its centre, and half its length. */
const TEAR = { angle: -0.35, half: 0.34, depth: 0.16 }

const carcassProfile = (radius: number, half: number) =>
  [
    [radius * 0.6, -half * 0.86],
    [radius * 0.8, -half],
    [radius * 0.93, -half * 0.94],
    [radius * 0.965, -half * 0.8],
    [radius * 0.965, half * 0.8],
    [radius * 0.93, half * 0.94],
    [radius * 0.8, half],
    [radius * 0.6, half * 0.86],
  ].map(([r, x]) => new Vector2(r, x))

/** Solid (super-elastic) tyre and its rim, axis along X, outer face towards +X. */
export function buildWheel(radius: number, width: number, lugs: number, torn = false) {
  const rim = radius * 0.6
  const half = width / 2
  const carcass = torn
    ? new LatheGeometry(carcassProfile(radius, half), 44, TEAR.angle + TEAR.half, Math.PI * 2 - TEAR.half * 2)
    : new LatheGeometry(carcassProfile(radius, half), 48)
  carcass.rotateZ(-Math.PI / 2)

  const tread = Array.from({ length: lugs * 2 }, (_, i) => i).flatMap((i) => {
    const side = i % 2 === 0 ? 1 : -1
    const angle = (i / (lugs * 2)) * Math.PI * 2
    if (torn && side === 1 && Math.abs(angle - Math.PI / 2 - TEAR.angle) < TEAR.half) return []
    const lug = box([half * 0.98, radius * 0.028, (Math.PI * radius) / lugs * 1.35], [side * half * 0.47, radius * 0.98, 0], [0, side * 0.35, 0])
    lug.rotateX(angle)
    return lug
  })

  const dish = new LatheGeometry(
    [
      [0.001, half * 0.3],
      [rim * 0.45, half * 0.3],
      [rim * 0.62, half * 0.12],
      [rim * 0.86, half * 0.16],
      [rim * 0.95, half * 0.8],
      [rim * 1.03, half * 0.88],
      [rim * 1.03, -half * 0.88],
    ].map(([r, x]) => new Vector2(r, x)),
    36,
  )
  dish.rotateZ(-Math.PI / 2)

  const bolts = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2
    return pin(0.011, 0.03, [half * 0.3, Math.cos(a) * rim * 0.53, Math.sin(a) * rim * 0.53], 6)
  })

  return {
    rubber: merge([carcass, ...tread]),
    rim: dish,
    steel: merge([...bolts, pin(rim * 0.24, 0.06, [half * 0.36, 0, 0])]),
  }
}

/** The sector left out of a torn tyre: same profile, with a ragged chunk missing on the outer shoulder. */
export function buildTornSector(radius: number, width: number) {
  const steps = 22
  const half = width / 2
  const profile = carcassProfile(radius, half).flatMap((point, i, all) =>
    i === all.length - 1 ? [point] : [point, point.clone().lerp(all[i + 1], 0.5)],
  )
  const sector = new LatheGeometry(profile, steps, TEAR.angle - TEAR.half, TEAR.half * 2)
  const positions = sector.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const step = Math.floor(i / profile.length)
    const along = Math.min(step, steps - step) / 3
    const across = (positions.getY(i) / half + 0.1) * 2
    const missing = Math.min(1, Math.max(0, along)) * Math.min(1, Math.max(0, across))
    const ragged = 0.75 + 0.25 * Math.sin(step * 1.1 + (i % profile.length) * 0.9)
    const r = Math.hypot(positions.getX(i), positions.getZ(i))
    if (r < radius * 0.75) continue
    const scale = 1 - TEAR.depth * missing * ragged
    positions.setXYZ(i, positions.getX(i) * scale, positions.getY(i) * (1 - 0.18 * missing * ragged), positions.getZ(i) * scale)
  }
  sector.computeVertexNormals()
  sector.rotateZ(-Math.PI / 2)
  return sector
}
