import { Suspense } from 'react'
import { Stats } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { GameScene } from './game/engine/GameScene'
import { useGameStore } from './store/useGameStore'
import { DebugPanel } from './ui/DebugPanel'
import { Hud } from './ui/Hud'
import { Inspection, InspectionReport, Menu } from './ui/StartOfShift'

export default function App() {
  const showFps = useGameStore((s) => s.settings.showFps)
  const phase = useGameStore((s) => s.phase)
  const run = useGameStore((s) => s.run)
  return (
    <>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 48, near: 0.05, far: 220, position: [3, 2, -4] }}>
        <color attach="background" args={['#cfd6dc']} />
        <fog attach="fog" args={['#c3cacf', 45, 210]} />
        <Suspense fallback={null}>
          <GameScene key={run} />
        </Suspense>
        {showFps && <Stats />}
      </Canvas>
      {phase === 'menu' && <Menu />}
      {phase === 'inspection' && <Inspection />}
      {phase === 'report' && <InspectionReport />}
      {phase === 'driving' && <Hud />}
      <DebugPanel />
    </>
  )
}
