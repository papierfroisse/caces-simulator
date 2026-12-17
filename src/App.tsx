import { Component, Suspense, type ReactNode } from 'react'
import { Stats } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { ACESFilmicToneMapping } from 'three'
import { GameScene } from './game/engine/GameScene'
import { useGameStore } from './store/useGameStore'
import { DebugPanel } from './ui/DebugPanel'
import { Hud } from './ui/Hud'
import { Inspection, InspectionReport, Menu } from './ui/StartOfShift'

class SceneBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }
  static getDerivedStateFromError(err: Error) {
    return { error: err.message || 'Erreur WebGL' }
  }
  render() {
    if (this.state.error) {
      return (
        <main className="panel panel-menu" role="alert">
          <h1>Scène 3D interrompue</h1>
          <p>{this.state.error}</p>
          <button className="primary" onClick={() => window.location.reload()}>
            Recharger le simulateur
          </button>
        </main>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const showFps = useGameStore((s) => s.settings.showFps)
  const phase = useGameStore((s) => s.phase)
  const run = useGameStore((s) => s.run)
  return (
    <SceneBoundary>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        camera={{ fov: 48, near: 0.05, far: 220, position: [3, 2, -4] }}
      >
        <color attach="background" args={['#1b2026']} />
        <fog attach="fog" args={['#2a313a', 55, 195]} />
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
    </SceneBoundary>
  )
}
