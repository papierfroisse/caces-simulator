import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'

const DISTANCE = 5.2
const HEIGHT = 2.5
const LOOK_HEIGHT = 1
/** 1/s, higher = the camera swings behind the truck faster */
const YAW_RESPONSE = 4
/** The view widens with speed to make it felt. Degrees, and m/s at which it is widest. */
const FOV_REST = 55
const FOV_FAST = 75
const FOV_FULL_SPEED = 5.5
const FOV_RESPONSE = 3

const forward = new Vector3()
const rotation = new Quaternion()

/**
 * Third-person camera. Position sticks to the truck, only the heading is smoothed.
 * Must be mounted after the physics step so it reads the pose of the current frame.
 */
export function FollowCamera({ target }: { target: RefObject<EcctrlVehicleHandle | null> }) {
  const yaw = useRef<number | null>(null)

  useFrame(({ camera }, delta) => {
    const body = target.current?.body
    if (!body) return
    const position = body.translation()
    forward.set(0, 0, 1).applyQuaternion(rotation.copy(body.rotation()))
    const targetYaw = Math.atan2(forward.x, forward.z)

    yaw.current ??= targetYaw
    const diff = Math.atan2(Math.sin(targetYaw - yaw.current), Math.cos(targetYaw - yaw.current))
    yaw.current += diff * (1 - Math.exp(-YAW_RESPONSE * delta))

    camera.position.set(
      position.x - Math.sin(yaw.current) * DISTANCE,
      position.y + HEIGHT,
      position.z - Math.cos(yaw.current) * DISTANCE,
    )
    camera.lookAt(position.x, position.y + LOOK_HEIGHT, position.z)

    if (camera instanceof PerspectiveCamera) {
      const velocity = body.linvel()
      const ratio = Math.min(1, Math.hypot(velocity.x, velocity.z) / FOV_FULL_SPEED)
      camera.fov = MathUtils.damp(camera.fov, MathUtils.lerp(FOV_REST, FOV_FAST, ratio), FOV_RESPONSE, delta)
      camera.updateProjectionMatrix()
    }
  })

  return null
}
