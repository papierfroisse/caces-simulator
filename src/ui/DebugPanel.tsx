import { useEffect } from 'react'
import { Leva, useControls } from 'leva'
import { DEFAULT_SETTINGS, useGameStore } from '../store/useGameStore'

/** Live tuning panel (F2). Leva only edits; the zustand store stays the single source of truth. */
export function DebugPanel() {
  const open = useGameStore((s) => s.debugPanelOpen)
  const update = useGameStore((s) => s.updateSettings)
  const toggle = useGameStore((s) => s.toggleDebugPanel)

  useControls('Chariot', {
    maxSpeedKmh: {
      label: 'Vitesse max (km/h)',
      value: DEFAULT_SETTINGS.maxSpeedKmh,
      min: 4,
      max: 25,
      step: 1,
      onChange: (maxSpeedKmh: number) => update({ maxSpeedKmh }),
    },
    acceleration: {
      label: 'Accélération (m/s²)',
      value: DEFAULT_SETTINGS.acceleration,
      min: 0.5,
      max: 5,
      step: 0.1,
      onChange: (acceleration: number) => update({ acceleration }),
    },
  })
  useControls('Debug', {
    debugPhysics: {
      label: 'Debug physique',
      value: DEFAULT_SETTINGS.debugPhysics,
      onChange: (debugPhysics: boolean) => update({ debugPhysics }),
    },
    showFps: {
      label: 'Compteur fps',
      value: DEFAULT_SETTINGS.showFps,
      onChange: (showFps: boolean) => update({ showFps }),
    },
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'F2' || e.repeat) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggle])

  return <Leva hidden={!open} titleBar={{ title: 'Réglages (F2)' }} theme={{ sizes: { rootWidth: '320px', controlWidth: '150px' } }} />
}
