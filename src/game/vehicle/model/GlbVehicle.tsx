import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { Box3, Vector3, type Mesh, type Object3D } from 'three'

export interface GlbVehicleProps {
  /** Path under /public, e.g. "/models/cat1a.glb" */
  url: string
  /** Target real-world overall length (along Z) in metres, used to auto-scale any imported GLB */
  targetLength: number
  /** Optional Y-axis rotation offset (rad) if the GLB faces +X / -Z instead of +Z */
  rotationY?: number
  /** Fallback procedural model rendered automatically when the GLB file is not yet present */
  fallback: ReactNode
}

function LoadedGlb({ url, targetLength, rotationY = 0 }: Omit<GlbVehicleProps, 'fallback'>) {
  const { scene } = useGLTF(url)

  const normalized = useMemo(() => {
    const clone: Object3D = scene.clone(true)
    clone.traverse((node) => {
      const mesh = node as Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        mesh.receiveShadow = true
      }
    })
    clone.rotation.y = rotationY
    clone.updateMatrixWorld(true)

    const box = new Box3().setFromObject(clone)
    const size = box.getSize(new Vector3())
    const maxHoriz = Math.max(size.x, size.z, 0.001)
    const scale = targetLength / maxHoriz
    clone.scale.setScalar(scale)
    clone.updateMatrixWorld(true)

    // Center X/Z and ground lowest vertex exactly at y = 0
    const scaledBox = new Box3().setFromObject(clone)
    const center = scaledBox.getCenter(new Vector3())
    clone.position.set(-center.x, -scaledBox.min.y, -center.z)
    return clone
  }, [scene, targetLength, rotationY])

  return <primitive object={normalized} />
}

class GlbErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * Checks whether a local GLB exists in `public/models/` (via HEAD request).
 * If present, loads & auto-normalizes it with PBR shadows; otherwise seamlessly renders `fallback`.
 */
export function GlbVehicle({ url, targetLength, rotationY = 0, fallback }: GlbVehicleProps) {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    let active = true
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        const type = res.headers.get('content-type') ?? ''
        // Vite dev server returns text/html (index.html) for missing files, so reject HTML responses.
        if (active && res.ok && !type.includes('text/html')) setAvailable(true)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [url])

  if (!available) return <>{fallback}</>

  return (
    <GlbErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedGlb url={url} targetLength={targetLength} rotationY={rotationY} />
      </Suspense>
    </GlbErrorBoundary>
  )
}
