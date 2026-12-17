import { useEffect } from 'react'
import { Leva, useControls } from 'leva'
import { DEFAULT_SETTINGS, useGameStore } from '../store/useGameStore'

/** Live tuning panel (F2). Leva only edits; the zustand store stays the single source of truth. */
export function DebugPanel() {
  const open = useGameStore((s) => s.debugPanelOpen)
  const update = useGameStore((s) => s.updateSettings)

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
  const [, setMargin] = useControls('Casse', () => ({
    forgiving: {
      label: 'Marge d’entraînement',
      value: DEFAULT_SETTINGS.forgiving,
      onChange: (forgiving: boolean) => update({ forgiving }),
    },
  }))
  // Also set from the menu
  const forgiving = useGameStore((s) => s.settings.forgiving)
  useEffect(() => setMargin({ forgiving }), [forgiving, setMargin])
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

  // A number field left focused would keep the keyboard for itself.
  useEffect(() => {
    if (!open && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }, [open])

  return <Leva hidden={!open} titleBar={{ title: 'Réglages (F2)' }} theme={{ sizes: { rootWidth: '320px', controlWidth: '150px' } }} />
}
