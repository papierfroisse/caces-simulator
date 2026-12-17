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
  /** The carried pallet is right above its place in a rack */
  aboveSlot: boolean
}

/** Last thing worth telling the driver about the loads or the racks. */
export type Notice = 'in-zone' | 'target' | 'stored' | 'elsewhere' | 'goods-lost' | 'pallet-broken' | 'rack-hit' | 'rack-collapsed'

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
  /** Slow mode, while Shift is held */
  creep: boolean
  /** Start-of-shift inspection */
  defects: readonly DefectId[]
  inspectionStep: number
  answers: Readonly<Record<string, Answer>>
  notice: Notice | null
  /** Ids of the pallets that lost their goods or broke */
  lostLoads: readonly string[]
  rackHits: number
  tipped: boolean
  /** Changes to rebuild the whole scene from scratch */
  run: number

  publish: (telemetry: Telemetry) => void
  updateSettings: (patch: Partial<Settings>) => void
  toggleDebugPanel: () => void
  cycleCamera: () => void
  toggleKey: () => void
  toggleParkingBrake: () => void
  toggleSeatBelt: () => void
  setCreep: (creep: boolean) => void
  startInspection: (defects: readonly DefectId[]) => void
  goToStep: (step: number) => void
  answer: (pointId: string, answer: Answer) => void
  finishInspection: () => void
  startDriving: () => void
  setNotice: (notice: Notice | null) => void
  reportLoss: (palletId: string, notice: 'goods-lost' | 'pallet-broken') => void
  reportRackHit: (notice: 'rack-hit' | 'rack-collapsed') => void
  reportTipOver: () => void
  restart: () => void
}

export const DEFAULT_SETTINGS: Settings = {
  // Toyota Traigo 80 brochure: 20 km/h unladen.
  maxSpeedKmh: 20,
  acceleration: 3,
  debugPhysics: false,
  showFps: true,
}

const CLEAN = { notice: null, lostLoads: [] as readonly string[], rackHits: 0, tipped: false }
const PARKED = { keyOn: false, parkingBrake: true, seatBelt: false, creep: false }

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
    aboveSlot: false,
  },
  settings: DEFAULT_SETTINGS,
  debugPanelOpen: false,
  cameraMode: 'chase',
  ...PARKED,
  defects: [],
  inspectionStep: 0,
  answers: {},
  ...CLEAN,
  run: 0,

  publish: (telemetry) => set({ telemetry }),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  toggleDebugPanel: () => set((s) => ({ debugPanelOpen: !s.debugPanelOpen })),
  cycleCamera: () =>
    set((s) => ({ cameraMode: CAMERA_MODES[(CAMERA_MODES.indexOf(s.cameraMode) + 1) % CAMERA_MODES.length] })),
  toggleKey: () => set((s) => ({ keyOn: !s.keyOn })),
  toggleParkingBrake: () => set((s) => ({ parkingBrake: !s.parkingBrake })),
  toggleSeatBelt: () => set((s) => ({ seatBelt: !s.seatBelt })),
  setCreep: (creep) => set({ creep }),
  startInspection: (defects) =>
    set({ phase: 'inspection', defects, inspectionStep: 0, answers: {}, ...PARKED, keyOn: true }),
  goToStep: (inspectionStep) => set({ inspectionStep }),
  answer: (pointId, answer) => set((s) => ({ answers: { ...s.answers, [pointId]: answer } })),
  finishInspection: () => set({ phase: 'report' }),
  // A truck with a defect is never driven: the driver gets a sound one.
  startDriving: () => set({ phase: 'driving', defects: [], ...PARKED }),
  setNotice: (notice) => set({ notice }),
  reportLoss: (id, notice) =>
    set((s) => ({ notice: s.notice === 'rack-collapsed' ? s.notice : notice, lostLoads: s.lostLoads.includes(id) ? s.lostLoads : [...s.lostLoads, id] })),
  // One knock lasts several steps: it counts once until something else happens.
  reportRackHit: (notice) =>
    set((s) => {
      if (s.notice === notice || s.notice === 'rack-collapsed') return s
      return { notice, rackHits: s.rackHits + (s.notice === 'rack-hit' ? 0 : 1) }
    }),
  reportTipOver: () => set({ tipped: true, keyOn: false }),
  restart: () => set((s) => ({ ...CLEAN, ...PARKED, run: s.run + 1 })),
}))
