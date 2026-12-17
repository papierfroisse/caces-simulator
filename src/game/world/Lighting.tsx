import { useRef, type RefObject } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import type { DirectionalLight } from 'three'
import type { TruckRig } from '../vehicle/truckRig'

const OFFSET = [7, 16, 5] as const
/** The shadow area follows the truck in whole steps, otherwise shadow edges shimmer. */
const STEP = 2

/** Overhead light strips reflected in paint and steel, plus one shadow-casting light. */
export function Lighting({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const light = useRef<DirectionalLight>(null)

  useFrame(() => {
    const body = rigRef.current.vehicle?.body
    if (!light.current || !body) return
    const { x, z } = body.translation()
    const cx = Math.round(x / STEP) * STEP
    const cz = Math.round(z / STEP) * STEP
    light.current.position.set(cx + OFFSET[0], OFFSET[1], cz + OFFSET[2])
    light.current.target.position.set(cx, 0, cz)
    light.current.target.updateMatrixWorld()
  })

  return (
    <>
      <Environment resolution={256} frames={1} environmentIntensity={0.85}>
        <color attach="background" args={['#232930']} />
        {[-9, -3, 3, 9].map((x) => (
          <Lightformer
            key={x}
            form="rect"
            intensity={7}
            color="#eef6ff"
            position={[x, 8, 0]}
            rotation-x={Math.PI / 2}
            scale={[0.8, 30, 1]}
          />
        ))}
        <Lightformer form="rect" intensity={1.0} color="#c8d8e8" position={[0, 3, -14]} scale={[24, 5, 1]} />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#3a3d40"
          position={[0, -5, 0]}
          rotation-x={-Math.PI / 2}
          scale={[32, 32, 1]}
        />
      </Environment>
      <hemisphereLight args={['#dce8f5', '#3d4248', 0.45]} />
      <directionalLight
        ref={light}
        castShadow
        position={[...OFFSET]}
        intensity={2.4}
        color="#f8fbff"
        shadow-mapSize={[2048, 2048]}
        shadow-radius={3}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-13, 13, 13, -13, 1, 40]} />
      </directionalLight>
    </>
  )
}
