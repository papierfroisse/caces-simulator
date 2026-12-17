import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { INSPECTION_POINTS } from '../exercises/inspection'
import { bodyMatrix, type TruckRig } from '../vehicle/truckRig'
import { FORKS } from '../vehicle/truckSpec'
import { HALL } from '../world/rackSpec'

const CHASE = { distance: 5.6, height: 3.3, lookHeight: 1.1 }
/** 1/s, higher = the camera swings behind the truck faster */
const YAW_RESPONSE = 4
/** The view widens with speed to make it felt. Degrees, and m/s at which it is widest. */
const FOV_REST = 55
const FOV_FAST = 72
const FOV_FULL_SPEED = 5.5
const FOV_CAB = 72
const FOV_RESPONSE = 3
const INSPECTION_RESPONSE = 5
/** px covered by the inspection panel: the view is centred on what is left. See .panel-inspection. */
const PANEL_WIDTH = 424

/** Keeps the camera on this side of the walls. */
const insideHall = (v: number, size: number) => MathUtils.clamp(v, 0.7 - size / 2, size / 2 - 0.7)

const truck = new Matrix4()
const eye = new Vector3()
const target = new Vector3()
const forward = new Vector3()

/**
 * Chase, cab and fork views, plus the fixed viewpoints of the inspection.
 * Must be mounted after the physics step so it reads the pose of the current frame.
 */
export function CameraRig({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const yaw = useRef<number | null>(null)
  const look = useRef(new Vector3())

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

    const bladeHeight = FORKS.loweredTop + rigRef.current.mast.lift
    if (cameraMode === 'cab') {
      camera.position.copy(eye.set(0, 1.78, -0.22).applyMatrix4(truck))
      // Looks down at low forks, and follows them up.
      camera.lookAt(target.set(0, Math.max(0.75, bladeHeight), 3).applyMatrix4(truck))
      setFov(FOV_CAB)
      return
    }

    if (cameraMode === 'forks') {
      camera.position.copy(eye.set(2.5, bladeHeight + 0.75, 2.9).applyMatrix4(truck))
      camera.lookAt(target.set(0, bladeHeight + 0.15, 1.8).applyMatrix4(truck))
      setFov(50)
      return
    }

    forward.setFromMatrixColumn(truck, 2)
    const targetYaw = Math.atan2(forward.x, forward.z)
    yaw.current ??= targetYaw
    const diff = Math.atan2(Math.sin(targetYaw - yaw.current), Math.cos(targetYaw - yaw.current))
    yaw.current += diff * (1 - Math.exp(-YAW_RESPONSE * delta))
    camera.position.set(
      insideHall(x - Math.sin(yaw.current) * CHASE.distance, HALL.width),
      y + CHASE.height,
      insideHall(z - Math.cos(yaw.current) * CHASE.distance, HALL.length),
    )
    camera.lookAt(x, y + CHASE.lookHeight, z)
    const velocity = body.linvel()
    const ratio = Math.min(1, Math.hypot(velocity.x, velocity.z) / FOV_FULL_SPEED)
    setFov(MathUtils.lerp(FOV_REST, FOV_FAST, ratio))
  })

  return null
}
