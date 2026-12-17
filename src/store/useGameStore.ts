import { create } from 'zustand'
import type { Answer, DefectId } from '../game/exercises/inspection'
import type { Engagement } from '../game/vehicle/engagement'

export interface Settings {
  maxSpeedKmh: number
  /** m/s² */
  acceleration: number
  debugPhysics: boolean
  showFps: boolean
}

/** Rounded values published by the simulation for the HUD and the truck's display. */
export interface Telemetry {
  /** Signed: negative when reversing */
  speedKmh: number
  forkHeightCm: number
  /** Positive = tilted back */
  tiltDeg: number
  steerDeg: number
  loadKg: number
  batteryPercent: number
  engagement: Engagement
}

export type Phase = 'menu' | 'inspection' | 'report' | 'driving'
export type CameraMode = 'chase' | 'cab' | 'forks'
const CAMERA_MODES: readonly CameraMode[] = ['chase', 'cab', 'forks']

interface GameState {
  phase: Phase
  telemetry: Telemetry
  settings: Settings
  debugPanelOpen: boolean
  cameraMode: CameraMode
  /** Driver's station */
  keyOn: boolean
  parkingBrake: boolean
  seatBelt: boolean
  /** Start-of-shift inspection */
  defects: readonly DefectId[]
  inspectionStep: number
  answers: Readonly<Record<string, Answer>>
  /** Last pallet put down: was it inside the drop zone? */
  lastDrop: 'in-zone' | 'elsewhere' | null

  publish: (telemetry: Telemetry) => void
  updateSettings: (patch: Partial<Settings>) => void
  toggleDebugPanel: () => void
  cycleCamera: () => void
  toggleKey: () => void
  toggleParkingBrake: () => void
  toggleSeatBelt: () => void
  startInspection: (defects: readonly DefectId[]) => void
  goToStep: (step: number) => void
  answer: (pointId: string, answer: Answer) => void
  finishInspection: () => void
  startDriving: () => void
  setLastDrop: (drop: GameState['lastDrop']) => void
}

export const DEFAULT_SETTINGS: Settings = {
  // Toyota Traigo 80 brochure: 20 km/h unladen.
  maxSpeedKmh: 20,
  acceleration: 3,
  debugPhysics: false,
  showFps: true,
}

const PARKED = { keyOn: false, parkingBrake: true, seatBelt: false }

export const useGameStore = create<GameState>()((set) => ({
  phase: 'menu',
  telemetry: {
    speedKmh: 0,
    forkHeightCm: 3,
    tiltDeg: 0,
    steerDeg: 0,
    loadKg: 0,
    batteryPercent: 80,
    engagement: 'away',
  },
  settings: DEFAULT_SETTINGS,
  debugPanelOpen: false,
  cameraMode: 'chase',
  ...PARKED,
  defects: [],
  inspectionStep: 0,
  answers: {},
  lastDrop: null,

  publish: (telemetry) => set({ telemetry }),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  toggleDebugPanel: () => set((s) => ({ debugPanelOpen: !s.debugPanelOpen })),
  cycleCamera: () =>
    set((s) => ({ cameraMode: CAMERA_MODES[(CAMERA_MODES.indexOf(s.cameraMode) + 1) % CAMERA_MODES.length] })),
  toggleKey: () => set((s) => ({ keyOn: !s.keyOn })),
  toggleParkingBrake: () => set((s) => ({ parkingBrake: !s.parkingBrake })),
  toggleSeatBelt: () => set((s) => ({ seatBelt: !s.seatBelt })),
  startInspection: (defects) =>
    set({ phase: 'inspection', defects, inspectionStep: 0, answers: {}, ...PARKED, keyOn: true }),
  goToStep: (inspectionStep) => set({ inspectionStep }),
  answer: (pointId, answer) => set((s) => ({ answers: { ...s.answers, [pointId]: answer } })),
  finishInspection: () => set({ phase: 'report' }),
  // A truck with a defect is never driven: the driver gets a sound one.
  startDriving: () => set({ phase: 'driving', defects: [], ...PARKED }),
  setLastDrop: (lastDrop) => set({ lastDrop }),
}))
