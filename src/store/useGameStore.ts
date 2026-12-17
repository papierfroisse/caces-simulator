import { create } from 'zustand'
import type { Answer, DefectId } from '../game/exercises/inspection'
import type { Engagement } from '../game/vehicle/engagement'
import { generateMission, type MissionType, type WmsMission } from '../game/wms/missions'
import { advancePickingOrder, advanceProcessStage, generatePickingOrder, remainingCutoffSeconds, type PickingOrder } from '../game/wms/pickingOrders'
import { START, type StartPlace } from '../game/world/layout'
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
  /** Truck world position & heading (rounded, for minimap & WMS guidance) */
  truckX: number
  truckZ: number
  truckYaw: number
}

/** Last thing worth telling the driver about the loads or the racks. */
export type Notice =
  | 'in-zone'
  | 'target'
  | 'stored'
  | 'elsewhere'
  | 'goods-lost'
  | 'pallet-broken'
  | 'mission-picked'
  | 'mission-done'
  | 'mission-wrong'
  | 'order-line-done'
  | 'order-ready-control'
  | 'order-controlled'
  | 'order-wrapped'
  | 'order-labeled'
  | 'order-done'
  | RackEvent

export type VehicleType = 'cat3' | 'cat1a' | 'cat5'

export interface PickerState {
  onFoot: boolean
  carryingCarton: boolean
  nearTargetPallet: boolean
  nearPrepPallet: boolean
  nearPicker: boolean
  inProcessZone: boolean
}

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
  /** Active vehicle category */
  vehicleType: VehicleType
  /** Active WMS mission in warehouse mode (Cat. 3) */
  mission: WmsMission | null
  completedMissions: number
  usedMissionPallets: readonly string[]
  /** Active picking order in warehouse mode (Cat. 1A) */
  pickingOrder: PickingOrder | null
  completedPickingOrders: number
  /** Orders completed on time before cut-off (for OTIF KPI) */
  otifPickingOrders: number
  pickerState: PickerState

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
  startDriving: (place?: StartPlace, vehicleType?: VehicleType) => void
  returnToMenu: () => void
  setNotice: (notice: Notice | null) => void
  reportLoss: (palletId: string, notice: 'goods-lost' | 'pallet-broken') => void
  reportRackHit: (notice: RackEvent) => void
  reportTipOver: () => void
  markMissionPicked: () => void
  completeMission: () => void
  nextMission: (preferredType?: MissionType) => void
  setPickerState: (patch: Partial<PickerState>) => void
  placePickedCarton: () => void
  validateProcessStep: () => void
  nextPickingOrder: () => void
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
const IDLE_PICKER: PickerState = {
  onFoot: false,
  carryingCarton: false,
  nearTargetPallet: false,
  nearPrepPallet: false,
  nearPicker: false,
  inProcessZone: false,
}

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
    truckX: 0,
    truckZ: 0,
    truckYaw: 0,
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
  vehicleType: 'cat3',
  mission: generateMission({ near: [START.warehouse[0], START.warehouse[2]], preferredType: 'receiving' }),
  completedMissions: 0,
  usedMissionPallets: [],
  pickingOrder: generatePickingOrder({ near: [START.warehouse[0], START.warehouse[2]] }),
  completedPickingOrders: 0,
  otifPickingOrders: 0,
  pickerState: IDLE_PICKER,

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
  startDriving: (place, vehicleType) =>
    set((s) => {
      const targetPlace = place ?? s.place
      const targetVehicle = vehicleType ?? (targetPlace === 'school' ? 'cat3' : s.vehicleType)
      const changed = targetPlace !== s.place || targetVehicle !== s.vehicleType
      const needsMission = targetPlace === 'warehouse' && (!s.mission || changed)
      const needsOrder = targetPlace === 'warehouse' && targetVehicle === 'cat1a' && (!s.pickingOrder || changed)
      return {
        phase: 'driving',
        defects: [],
        ...PARKED,
        // Standing Cat. 1A order picker has no seat belt
        seatBelt: targetVehicle === 'cat1a',
        pickerState: IDLE_PICKER,
        ...(changed && { ...CLEAN, place: targetPlace, vehicleType: targetVehicle, run: s.run + 1 }),
        ...(needsMission && {
          mission: generateMission({
            near: [START.warehouse[0], START.warehouse[2]],
            preferredType: targetVehicle === 'cat5' ? 'restock' : 'receiving',
            maxLevel: targetVehicle === 'cat5' ? 4 : 2,
          }),
          usedMissionPallets: [],
          completedMissions: changed ? 0 : s.completedMissions,
        }),
        ...(needsOrder && {
          pickingOrder: generatePickingOrder({ near: [START.warehouse[0], START.warehouse[2]] }),
          completedPickingOrders: changed ? 0 : s.completedPickingOrders,
          otifPickingOrders: changed ? 0 : s.otifPickingOrders,
        }),
      }
    }),
  returnToMenu: () => set({ phase: 'menu', creep: false }),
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
  markMissionPicked: () =>
    set((s) => {
      if (!s.mission || s.mission.status !== 'pickup') return s
      return { mission: { ...s.mission, status: 'carry' }, notice: 'mission-picked' }
    }),
  completeMission: () =>
    set((s) => {
      if (!s.mission) return s
      const used = [...s.usedMissionPallets, s.mission.palletId]
      const next = generateMission({
        excludePalletIds: new Set(used),
        near: [s.telemetry.truckX, s.telemetry.truckZ],
        maxLevel: s.vehicleType === 'cat5' ? 4 : 2,
      })
      return {
        completedMissions: s.completedMissions + 1,
        usedMissionPallets: used,
        mission: next,
        notice: 'mission-done',
      }
    }),
  nextMission: (preferredType) =>
    set((s) => {
      const exclude = new Set(s.usedMissionPallets)
      if (s.mission) exclude.add(s.mission.palletId)
      const maxLevel = s.vehicleType === 'cat5' ? 4 : 2
      const next = generateMission({
        excludePalletIds: exclude,
        near: [s.telemetry.truckX, s.telemetry.truckZ],
        preferredType,
        maxLevel,
      })
      return { mission: next ?? generateMission({ near: [s.telemetry.truckX, s.telemetry.truckZ], preferredType, maxLevel }) }
    }),
  setPickerState: (patch) => set((s) => ({ pickerState: { ...s.pickerState, ...patch } })),
  placePickedCarton: () =>
    set((s) => {
      if (!s.pickingOrder) return s
      const { order, lineDone, pickingDone } = advancePickingOrder(s.pickingOrder)
      return {
        pickingOrder: order,
        pickerState: { ...s.pickerState, carryingCarton: false },
        notice: pickingDone ? 'order-ready-control' : lineDone ? 'order-line-done' : s.notice,
      }
    }),
  validateProcessStep: () =>
    set((s) => {
      if (!s.pickingOrder) return s
      const { order, completed } = advanceProcessStage(s.pickingOrder)
      if (completed) {
        const onTime = remainingCutoffSeconds(s.pickingOrder) >= 0
        return {
          completedPickingOrders: s.completedPickingOrders + 1,
          otifPickingOrders: s.otifPickingOrders + (onTime ? 1 : 0),
          pickingOrder: generatePickingOrder({ near: [s.telemetry.truckX, s.telemetry.truckZ] }),
          pickerState: { ...s.pickerState, inProcessZone: false },
          notice: 'order-done',
        }
      }
      const nextNotice: Notice =
        order.stage === 'wrapping' ? 'order-controlled' : order.stage === 'labeling' ? 'order-wrapped' : 'order-labeled'
      return {
        pickingOrder: order,
        pickerState: { ...s.pickerState, inProcessZone: false },
        notice: nextNotice,
      }
    }),
  nextPickingOrder: () =>
    set((s) => ({
      pickingOrder: generatePickingOrder({ near: [s.telemetry.truckX, s.telemetry.truckZ] }),
      pickerState: { ...s.pickerState, carryingCarton: false },
    })),
  restart: () =>
    set((s) => ({
      ...CLEAN,
      ...PARKED,
      seatBelt: s.vehicleType === 'cat1a',
      pickerState: IDLE_PICKER,
      run: s.run + 1,
      mission:
        s.place === 'warehouse'
          ? generateMission({ near: [START.warehouse[0], START.warehouse[2]], preferredType: 'receiving' })
          : s.mission,
      pickingOrder:
        s.place === 'warehouse' && s.vehicleType === 'cat1a'
          ? generatePickingOrder({ near: [START.warehouse[0], START.warehouse[2]] })
          : s.pickingOrder,
      usedMissionPallets: [],
    })),
}))
