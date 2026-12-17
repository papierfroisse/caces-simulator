import { Suspense } from 'react'
import { Stats } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { GameScene } from './game/engine/GameScene'
import { useGameStore } from './store/useGameStore'
import { DebugPanel } from './ui/DebugPanel'
import { Hud } from './ui/Hud'

export default function App() {
  const showFps = useGameStore((s) => s.settings.showFps)
  return (
    <>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 55, near: 0.1, far: 150, position: [0, 2.5, -5.2] }}>
        <color attach="background" args={['#dfe5ea']} />
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
        {showFps && <Stats />}
      </Canvas>
      <Hud />
      <DebugPanel />
    </>
  )
}
