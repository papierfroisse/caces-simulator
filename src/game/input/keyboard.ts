import { useEffect } from 'react'

export type Action =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'brake'
  | 'raise'
  | 'lower'
  | 'tiltBack'
  | 'tiltForward'
  | 'reachOut'
  | 'reachIn'
export type DriveInput = Readonly<Record<Action, boolean>>

/**
 * Physical key codes: KeyW/KeyA are the keys labelled Z/Q on an AZERTY keyboard,
 * so ZQSD (and WASD on QWERTY) both work, whatever the Caps Lock state.
 */
const KEY_MAP: Readonly<Record<string, Action>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'backward',
  ArrowDown: 'backward',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'brake',
  KeyR: 'raise',
  KeyF: 'lower',
  KeyT: 'tiltBack',
  KeyG: 'tiltForward',
  KeyY: 'reachOut',
  KeyU: 'reachIn',
}

export const IDLE_INPUT: DriveInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  brake: false,
  raise: false,
  lower: false,
  tiltBack: false,
  tiltForward: false,
  reachOut: false,
  reachIn: false,
}

const pressedCodes = new Set<string>()

export function readDriveInput(): DriveInput {
  const input: Record<Action, boolean> = { ...IDLE_INPUT }
  for (const code of pressedCodes) input[KEY_MAP[code]] = true
  return input
}

/** A ticked box or a moved slider keeps the focus, but nobody types in it: the truck must still obey. */
export const isTextField = (target: EventTarget | null) =>
  (target instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button'].includes(target.type)) ||
  target instanceof HTMLTextAreaElement

/** Mount once. Releases every key on blur, otherwise the truck would keep driving after Alt+Tab. */
export function useKeyboardInput() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.code in KEY_MAP) || e.ctrlKey || e.metaKey || isTextField(e.target)) return
      e.preventDefault()
      pressedCodes.add(e.code)
    }
    const onKeyUp = (e: KeyboardEvent) => pressedCodes.delete(e.code)
    const releaseAll = () => pressedCodes.clear()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [])
}
