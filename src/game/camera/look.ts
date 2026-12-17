/** What the driver adds to a viewpoint with the mouse. Angles in rad. */
export interface Look {
  /** Positive = towards the left */
  yaw: number
  /** Positive = down */
  pitch: number
  /** Multiplies the distance to what is looked at */
  zoom: number
}

const DRAG_SPEED = 0.005
const WHEEL_SPEED = 0.001
const MIN_ZOOM = 0.45
const MAX_ZOOM = 2

export const CENTRED: Look = { yaw: 0, pitch: 0, zoom: 1 }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Drag by (dx, dy) px: the view turns the way the mouse goes. Stays between the pitch limits of the viewpoint. */
export function drag(look: Look, dx: number, dy: number, [min, max]: readonly [number, number]): Look {
  return { ...look, yaw: look.yaw - dx * DRAG_SPEED, pitch: clamp(look.pitch + dy * DRAG_SPEED, min, max) }
}

export function wheel(look: Look, delta: number): Look {
  return { ...look, zoom: clamp(look.zoom * Math.exp(delta * WHEEL_SPEED), MIN_ZOOM, MAX_ZOOM) }
}

/** Unit vector of a view direction, Z forward and X left. */
export function direction(yaw: number, pitch: number): [number, number, number] {
  return [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
}
