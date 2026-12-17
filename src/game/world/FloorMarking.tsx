import { useMemo } from 'react'
import { box, merge } from '../engine/geometry'

export interface MarkingProps {
  x: number
  z: number
  width: number
  length: number
  color: string
}

/** Painted outline on the floor. */
export function FloorMarking({ x, z, width, length, color }: MarkingProps) {
  const geometry = useMemo(() => {
    const line = 0.08
    return merge([
      box([width + line, 0.002, line], [0, 0, length / 2]),
      box([width + line, 0.002, line], [0, 0, -length / 2]),
      box([line, 0.002, length], [width / 2, 0, 0]),
      box([line, 0.002, length], [-width / 2, 0, 0]),
    ])
  }, [width, length])
  return (
    <mesh geometry={geometry} position={[x, 0.002, z]} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  )
}
