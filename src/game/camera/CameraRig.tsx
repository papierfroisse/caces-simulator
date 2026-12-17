import { useEffect, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { useGameStore, type CameraMode } from '../../store/useGameStore'
import { INSPECTION_POINTS } from '../exercises/inspection'
import { bodyMatrix, type TruckRig } from '../vehicle/truckRig'
import { FORKS } from '../vehicle/truckSpec'
import { DOCKS, HALL, HALL_HEIGHT, TRAILER } from '../world/layout'
import { CENTRED, direction, drag, wheel, type Look } from './look'

interface View {
  /** Direction of the view, from the front of the truck. Rad, positive = left, then positive = down */
  yaw: number
  pitch: number
  /** m, to what is looked at */
  distance: number
  fov: number
  /** How far the mouse may tilt the view, rad */
  tilt: readonly [number, number]
}

const VIEWS: Record<CameraMode, View> = {
  chase: { yaw: 0, pitch: 0.37, distance: 6, fov: 55, tilt: [-0.5, 1.1] },
  cab: { yaw: 0, pitch: 0, distance: 0, fov: 72, tilt: [-1.2, 0.9] },
  // From beside the mast, so that both the blades and what they enter stay in sight.
  forks: { yaw: -0.96, pitch: 0.25, distance: 3, fov: 50, tilt: [-0.8, 1.2] },
  top: { yaw: 0, pitch: 1.5, distance: 6, fov: 62, tilt: [-1.2, 0] },
}
const LOOK_HEIGHT = 1.1
const CAB_EYE = [0, 1.78, -0.22] as const
/** m, the view from above is centred on the forks rather than on the seat */
const TOP_AHEAD = 1.3
const LOOK_RESPONSE = 14
/** 1/s, higher = the camera swings behind the truck faster */
const YAW_RESPONSE = 4
/** The view widens with speed to make it felt. Degrees, and m/s at which it is widest. */
const FOV_FAST = 72
const FOV_FULL_SPEED = 5.5
const FOV_CAB = VIEWS.cab.fov
const FOV_RESPONSE = 3
const INSPECTION_RESPONSE = 5
/** px covered by the inspection panel: the view is centred on what is left. See .panel-inspection. */
const PANEL_WIDTH = 424

/** Keeps the camera inside the hall, or inside an open trailer when the truck drives into a dock. */
function clampCamera(pos: Vector3, truckX: number, truckZ: number) {
  const southWall = -HALL.length / 2
  const trailerDock = DOCKS.find((d) => d.trailer && Math.abs(truckX - d.x) < TRAILER.width / 2 + 0.4)
  if (trailerDock && (truckZ < southWall + 2.5 || pos.z < southWall + 0.7)) {
    const insideTrailer = pos.z < southWall
    if (insideTrailer) {
      return [
        MathUtils.clamp(pos.x, trailerDock.x - TRAILER.width / 2 + 0.25, trailerDock.x + TRAILER.width / 2 - 0.25),
        MathUtils.clamp(pos.y, 0.25, TRAILER.height - 0.25),
        MathUtils.clamp(pos.z, southWall - 0.4 - TRAILER.length + 0.4, HALL.length / 2 - 0.7),
      ] as const
    }
  }
  return [
    MathUtils.clamp(pos.x, 0.7 - HALL.width / 2, HALL.width / 2 - 0.7),
    MathUtils.clamp(pos.y, 0.25, HALL_HEIGHT - 0.9),
    MathUtils.clamp(pos.z, 0.7 - HALL.length / 2, HALL.length / 2 - 0.7),
  ] as const
}

const truck = new Matrix4()
const eye = new Vector3()
const target = new Vector3()
const forward = new Vector3()

/**
 * Chase, cab, fork and top views that the mouse can turn, plus the fixed viewpoints of the inspection.
 * Must be mounted after the physics step so it reads the pose of the current frame.
 */
export function CameraRig({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const yaw = useRef<number | null>(null)
  const look = useRef(new Vector3())
  const looks = useRef<Record<CameraMode, Look>>({ chase: CENTRED, cab: CENTRED, forks: CENTRED, top: CENTRED })
  const shown = useRef({ ...CENTRED })
  const lastMode = useRef<CameraMode>('chase')
  const behind = useRef(false)
  const canvas = useThree((s) => s.gl.domElement)

  // Drag: turn. Wheel: zoom. Double click: back to the usual view. V held: look behind.
  useEffect(() => {
    const listeners = new AbortController()
    const { signal } = listeners
    const driving = () => useGameStore.getState().phase === 'driving'
    const change = (next: (look: Look, view: View) => Look) => {
      const { cameraMode } = useGameStore.getState()
      looks.current[cameraMode] = next(looks.current[cameraMode], VIEWS[cameraMode])
    }
    const setBehind = (held: boolean) => (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey) behind.current = held && driving()
    }
    canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId), { signal })
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (canvas.hasPointerCapture(e.pointerId) && driving())
          change((l, view) => drag(l, e.movementX, e.movementY, view.tilt))
      },
      { signal },
    )
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (driving()) change((l) => wheel(l, e.deltaY))
      },
      { signal, passive: false },
    )
    canvas.addEventListener(
      'dblclick',
      () => {
        // The short way back after several turns.
        shown.current.yaw = Math.atan2(Math.sin(shown.current.yaw), Math.cos(shown.current.yaw))
        change(() => CENTRED)
      },
      { signal },
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    window.addEventListener('keydown', setBehind(true), { signal })
    window.addEventListener('keyup', setBehind(false), { signal })
    window.addEventListener('blur', () => (behind.current = false), { signal })
    return () => listeners.abort()
  }, [canvas])

  useFrame(({ camera, clock, size }, delta) => {
    const body = rigRef.current.vehicle?.body
    if (!body || !(camera instanceof PerspectiveCamera)) return
    const { phase, cameraMode, inspectionStep } = useGameStore.getState()
    bodyMatrix(body, truck)
    const { x, y, z } = body.translation()
    const setFov = (fov: number) => {
      camera.fov = MathUtils.damp(camera.fov, fov, FOV_RESPONSE, delta)
      camera.updateProjectionMatrix()
    }

    if (phase === 'inspection') {
      const beside = size.width > PANEL_WIDTH * 1.8
      const [dx, dy] = beside ? [-PANEL_WIDTH / 2, 0] : [0, size.height / 4]
      camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height)
      const { camera: view } = INSPECTION_POINTS[inspectionStep]
      const t = 1 - Math.exp(-INSPECTION_RESPONSE * delta)
      camera.position.lerp(eye.set(...view.position).applyMatrix4(truck), t)
      look.current.lerp(target.set(...view.target).applyMatrix4(truck), t)
      camera.lookAt(look.current)
      setFov(50)
      return
    }

    if (camera.view?.enabled) camera.clearViewOffset()

    if (phase !== 'driving') {
      const angle = clock.elapsedTime * 0.15 + 0.6
      camera.position.set(x + Math.sin(angle) * 4.6, y + 2.1, z + Math.cos(angle) * 4.6)
      look.current.set(x, y + 1, z + 0.3)
      camera.lookAt(look.current)
      setFov(48)
      return
    }

    // Turns smoothly after the mouse, then adds it to the viewpoint.
    const ease = 1 - Math.exp(-LOOK_RESPONSE * delta)
    const wanted = looks.current[cameraMode]
    if (lastMode.current !== cameraMode) Object.assign(shown.current, wanted)
    lastMode.current = cameraMode
    shown.current.yaw += (wanted.yaw + (behind.current ? Math.PI : 0) - shown.current.yaw) * ease
    shown.current.pitch += (wanted.pitch - shown.current.pitch) * ease
    shown.current.zoom += (wanted.zoom - shown.current.zoom) * ease
    const { yaw: lookYaw, pitch: lookPitch, zoom } = shown.current
    const view = VIEWS[cameraMode]
    const op = rigRef.current.operator

    // First-person walking view when stepped off the Cat. 1A order picker
    if (op.onFoot) {
      camera.position.set(op.position.x, 1.68, op.position.z)
      const [dx, dy, dz] = direction(op.yaw + lookYaw, lookPitch)
      target.set(op.position.x + dx, 1.68 + dy, op.position.z + dz)
      camera.lookAt(target)
      setFov(70)
      return
    }

    const bladeHeight = FORKS.loweredTop + rigRef.current.mast.lift

    if (cameraMode === 'cab') {
      const vehicleType = useGameStore.getState().vehicleType
      if (vehicleType === 'cat1a') {
        // Standing operator eye position looking over the black guard bar & WMS terminal
        const standEye = [0, 1.66, 0.18] as const
        camera.position.copy(eye.set(...standEye).applyMatrix4(truck))
        target.set(...direction(lookYaw, 0.12 + lookPitch)).add(eye.set(...standEye))
        camera.lookAt(target.applyMatrix4(truck))
        setFov(FOV_CAB * MathUtils.clamp(zoom, 0.6, 1.2))
        return
      }
      // Looks down at low forks, and follows them up.
      const pitch = Math.atan2(CAB_EYE[1] - Math.max(0.75, bladeHeight), 3)
      camera.position.copy(eye.set(...CAB_EYE).applyMatrix4(truck))
      target.set(...direction(lookYaw, pitch + lookPitch)).add(eye.set(...CAB_EYE))
      camera.lookAt(target.applyMatrix4(truck))
      setFov(FOV_CAB * MathUtils.clamp(zoom, 0.5, 1.2))
      return
    }

    if (cameraMode === 'forks') {
      target.set(0, bladeHeight + 0.15, 1.8)
      eye.set(...direction(view.yaw + lookYaw, view.pitch + lookPitch)).multiplyScalar(-view.distance * zoom).add(target)
      target.applyMatrix4(truck)
      eye.applyMatrix4(truck)
    } else {
      forward.setFromMatrixColumn(truck, 2)
      const truckYaw = Math.atan2(forward.x, forward.z)
      yaw.current ??= truckYaw
      const diff = Math.atan2(Math.sin(truckYaw - yaw.current), Math.cos(truckYaw - yaw.current))
      yaw.current += diff * (1 - Math.exp(-YAW_RESPONSE * delta))
      const ahead = cameraMode === 'top' ? TOP_AHEAD : 0
      target.set(x + forward.x * ahead, y + LOOK_HEIGHT, z + forward.z * ahead)
      eye
        .set(...direction(yaw.current + view.yaw + lookYaw, view.pitch + lookPitch))
        .multiplyScalar(-view.distance * zoom)
        .add(target)
    }
    const [cx, cy, cz] = clampCamera(eye, x, z)
    camera.position.set(cx, cy, cz)
    camera.lookAt(target)
    if (cameraMode !== 'chase') return setFov(view.fov)
    const velocity = body.linvel()
    const ratio = Math.min(1, Math.hypot(velocity.x, velocity.z) / FOV_FULL_SPEED)
    setFov(MathUtils.lerp(view.fov, FOV_FAST, ratio))
  })

  return null
}
