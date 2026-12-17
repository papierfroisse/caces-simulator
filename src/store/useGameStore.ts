import { create } from 'zustand'
import type { Answer, DefectId } from '../game/exercises/inspection'
import type { Engagement } from '../game/vehicle/engagement'
import type { StartPlace } from '../game/world/layout'
import type { RackEvent } from '../game/world/RackSystem'

export interface Settings {
  maxSpeedKmh: number
  /** m/s² */
  acceleration: number
  debugPhysics: boolean
  showFps: boolean
  /** Training margin: pallets and racks withstand more than real ones */
  forgiving: boolean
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
export type Notice = 'in-zone' | 'target' | 'stored' | 'elsewhere' | 'goods-lost' | 'pallet-broken' | RackEvent

/** From the lightest knock to the worst */
const RACK_EVENTS: readonly (Notice | null)[] = ['rack-touched', 'rack-hit', 'rack-collapsed'] satisfies RackEvent[]

export type Phase = 'menu' | 'inspection' | 'report' | 'driving'
export type CameraMode = 'chase' | 'cab' | 'forks' | 'top'
const CAMERA_MODES: readonly CameraMode[] = ['chase', 'cab', 'forks', 'top']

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
  /** Where the truck starts */
  place: StartPlace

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
  startDriving: (place?: StartPlace) => void
  setNotice: (notice: Notice | null) => void
  reportLoss: (palletId: string, notice: 'goods-lost' | 'pallet-broken') => void
  reportRackHit: (notice: RackEvent) => void
  reportTipOver: () => void
  restart: () => void
}

export const DEFAULT_SETTINGS: Settings = {
  // Toyota Traigo 80 brochure: 20 km/h unladen.
  maxSpeedKmh: 20,
  acceleration: 3,
  debugPhysics: false,
  showFps: true,
  forgiving: true,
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
  place: 'warehouse',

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
  startDriving: (place) =>
    set((s) => {
      const moved = place !== undefined && place !== s.place
      return { phase: 'driving', defects: [], ...PARKED, ...(moved && { ...CLEAN, place, run: s.run + 1 }) }
    }),
  setNotice: (notice) => set({ notice }),
  reportLoss: (id, notice) =>
    set((s) => ({ notice: s.notice === 'rack-collapsed' ? s.notice : notice, lostLoads: s.lostLoads.includes(id) ? s.lostLoads : [...s.lostLoads, id] })),
  // One knock lasts several steps: it counts once until something else happens.
  reportRackHit: (notice) =>
    set((s) => {
      const current = RACK_EVENTS.indexOf(s.notice)
      if (current >= RACK_EVENTS.indexOf(notice)) return s
      return { notice, rackHits: s.rackHits + (current < 0 ? 1 : 0) }
    }),
  reportTipOver: () => set({ tipped: true, keyOn: false }),
  restart: () => set((s) => ({ ...CLEAN, ...PARKED, run: s.run + 1 })),
}))
