import { create } from 'zustand'

export interface Settings {
  maxSpeedKmh: number
  /** m/s² */
  acceleration: number
  debugPhysics: boolean
  showFps: boolean
}

interface GameState {
  /** Signed: negative when reversing. Written by the simulation, read by the HUD. */
  speedKmh: number
  settings: Settings
  debugPanelOpen: boolean
  setSpeedKmh: (speedKmh: number) => void
  updateSettings: (patch: Partial<Settings>) => void
  toggleDebugPanel: () => void
}

export const DEFAULT_SETTINGS: Settings = {
  maxSpeedKmh: 14,
  acceleration: 2,
  debugPhysics: false,
  showFps: true,
}

export const useGameStore = create<GameState>()((set) => ({
  speedKmh: 0,
  settings: DEFAULT_SETTINGS,
  debugPanelOpen: true,
  setSpeedKmh: (speedKmh) => set({ speedKmh }),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  toggleDebugPanel: () => set((s) => ({ debugPanelOpen: !s.debugPanelOpen })),
}))
