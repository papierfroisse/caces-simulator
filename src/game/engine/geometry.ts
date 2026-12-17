import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type V3 = readonly [number, number, number]

const place = <T extends BufferGeometry>(g: T, [x, y, z]: V3, [rx, ry, rz]: V3 = [0, 0, 0]): T => {
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

export const box = (size: V3, at: V3, rotation?: V3) => place(new BoxGeometry(...size), at, rotation)

export const roundedBox = (size: V3, radius: number, at: V3, rotation?: V3, segments = 3) =>
  place(new RoundedBoxGeometry(...size, segments, radius), at, rotation)

/** Cylinder along Y unless rotated. */
export const cylinder = (radius: number, length: number, at: V3, rotation?: V3, segments = 20) =>
  place(new CylinderGeometry(radius, radius, length, segments), at, rotation)

/** Cylinder along X (axles, pins, pulleys). */
export const pin = (radius: number, length: number, at: V3, segments = 20) =>
  cylinder(radius, length, at, [0, 0, Math.PI / 2], segments)

export const tube = (points: readonly V3[], radius: number, segments = 32, tension = 0.5) =>
  new TubeGeometry(
    new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', tension),
    segments,
    radius,
    8,
  )

/** Extrudes a side profile drawn as (z, y) across the width (X), centred on `x`. */
export function sideProfile(shape: Shape | readonly (readonly [number, number])[], width: number, bevel = 0, x = 0) {
  let outline: Shape
  if (shape instanceof Shape) outline = shape
  else {
    outline = new Shape()
    shape.forEach(([z, y], i) => (i === 0 ? outline.moveTo(z, y) : outline.lineTo(z, y)))
    outline.closePath()
  }
  const depth = width - 2 * bevel
  const g = new ExtrudeGeometry(outline, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 20,
  })
  g.translate(0, 0, -depth / 2)
  g.rotateY(-Math.PI / 2)
  g.translate(x, 0, 0)
  return toCreasedNormals(g, 0.6)
}

/** Merges parts sharing a material into one draw call. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(
    parts.map((p) => {
      const g = p.index ? p.toNonIndexed() : p
      for (const name of Object.keys(g.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
      }
      g.clearGroups()
      return g
    }),
  )
  if (!merged) throw new Error('Geometries could not be merged')
  return merged
}

/** Same part on both sides of the truck. */
export const mirrored = (make: (side: 1 | -1) => BufferGeometry | BufferGeometry[]) =>
  ([1, -1] as const).flatMap((side) => make(side))
