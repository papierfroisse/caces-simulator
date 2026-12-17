import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, MeshPhysicalMaterial, MeshStandardMaterial, type Group, type Mesh, type Object3D } from 'three'
import { useGameStore } from '../../../store/useGameStore'
import { box, merge, roundedBox } from '../../engine/geometry'
import { cardboardTexture, woodTexture } from '../../engine/textures'
import { totalPickedCartons } from '../../wms/pickingOrders'
import { CARTON, cartonPositions, PALLET, WOOD_PIECES } from '../../world/palletSpec'
import type { TruckRig } from '../truckRig'
import { PICKER_PALLET_Z } from './OrderPickerModel'

const GLB_URL = '/models/cat1a_rigged.glb'

const woodMat = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 })
const cartonMat = new MeshStandardMaterial({ map: cardboardTexture(), roughness: 0.92 })
const wrapFilmMat = new MeshPhysicalMaterial({
  color: '#f2f8ff',
  transparent: true,
  opacity: 0.24,
  roughness: 0.08,
  clearcoat: 1,
  reflectivity: 0.9,
  depthWrite: false,
})
const ssccLabelMat = new MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.55 })

const palletGeo = merge(WOOD_PIECES.map(({ size, at }) => box(size, at)))
const cartonGeo = roundedBox([CARTON.size - 0.012, CARTON.height - 0.006, CARTON.size - 0.012], 0.008, [0, 0, 0], undefined, 1)
const ALL_SLOTS = cartonPositions(4)

/**
 * Blender 5.3 rigged Cat. 1A Order Picker model.
 * Binds `Cat1A_SteeringPivot` and `Cat1A_Beacon` from the GLB while keeping the dynamic
 * preparation pallet (cartons + 3D shrink-wrap + SSCC label) and red safety floor lasers.
 */
export function Cat1AGlbModel({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const { scene } = useGLTF(GLB_URL)
  const safetyLights = useRef<Group>(null)
  const steeringRef = useRef<Object3D | null>(null)
  const beaconMatRef = useRef<MeshStandardMaterial | null>(null)

  const root = useMemo(() => {
    const clone: Object3D = scene.clone(true)
    clone.traverse((node) => {
      const mesh = node as Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        mesh.receiveShadow = true
      }
    })
    return clone
  }, [scene])

  useEffect(() => {
    steeringRef.current = root.getObjectByName('Cat1A_SteeringPivot') ?? null
    const beacon = root.getObjectByName('Cat1A_Beacon') as Mesh | undefined
    if (beacon?.isMesh && beacon.material instanceof MeshStandardMaterial) {
      const mat = beacon.material.clone() as MeshStandardMaterial
      beacon.material = mat
      beaconMatRef.current = mat
    } else {
      beaconMatRef.current = null
    }
  }, [root])

  const pickedCount = useGameStore((s) => (s.pickingOrder ? totalPickedCartons(s.pickingOrder) : 0))
  const wrapped = useGameStore((s) => Boolean(s.pickingOrder?.wrapped))
  const labeled = useGameStore((s) => Boolean(s.pickingOrder?.labeled))
  const cartons = useMemo(() => ALL_SLOTS.slice(0, Math.min(pickedCount, ALL_SLOTS.length)), [pickedCount])
  const wrapHeight = Math.max(CARTON.height, Math.ceil(Math.max(1, pickedCount) / 6) * CARTON.height)

  useFrame(({ clock }) => {
    if (steeringRef.current) steeringRef.current.rotation.y = rigRef.current.steerAngle * 1.35
    const { phase, keyOn } = useGameStore.getState()
    const active = phase === 'driving' && keyOn
    if (beaconMatRef.current) beaconMatRef.current.emissiveIntensity = active && clock.elapsedTime % 1 < 0.15 ? 6 : 0.4
    if (safetyLights.current) safetyLights.current.visible = active
  })

  return (
    <>
      <primitive object={root} />

      {/* Dynamic preparation Euro pallet carried on the rear steel forks */}
      <group position={[0, 0.098, PICKER_PALLET_Z]}>
        <mesh geometry={palletGeo} material={woodMat} castShadow receiveShadow />
        {cartons.map((at, i) => (
          <mesh key={i} geometry={cartonGeo} material={cartonMat} position={[at[0], at[1], at[2]]} castShadow receiveShadow />
        ))}
        {wrapped && pickedCount > 0 && (
          <mesh position={[0, PALLET.height + wrapHeight / 2, 0]} material={wrapFilmMat}>
            <boxGeometry args={[0.82, wrapHeight + 0.02, 1.22]} />
          </mesh>
        )}
        {labeled && pickedCount > 0 && (
          <mesh position={[0, PALLET.height + Math.min(0.32, wrapHeight * 0.6), -0.615]} material={ssccLabelMat}>
            <planeGeometry args={[0.24, 0.16]} />
          </mesh>
        )}
      </group>

      {/* Floor safety zone (red perimeter laser lines + front BlueSpot + vivid red rack spill light) */}
      <group ref={safetyLights} visible={false} position-y={0.008}>
        {([1, -1] as const).map((side) => (
          <mesh key={side} position={[side * 0.96, 0, -0.15]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.055, 2.7]} />
            <meshBasicMaterial color="#ff2020" transparent opacity={0.7} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, 2.8]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.3, 24]} />
          <meshBasicMaterial color="#1f88ff" transparent opacity={0.62} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 0.34, 0.1]} color="#ff1810" intensity={14} distance={6.5} decay={2} />
      </group>
    </>
  )
}

useGLTF.preload(GLB_URL)
