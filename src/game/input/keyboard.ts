import { useEffect } from 'react'

export type Action = 'forward' | 'backward' | 'left' | 'right' | 'brake'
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
}

const pressedCodes = new Set<string>()

export function readDriveInput(): DriveInput {
  const input: Record<Action, boolean> = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
  }
  for (const code of pressedCodes) input[KEY_MAP[code]] = true
  return input
}

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement

/** Mount once. Releases every key on blur, otherwise the truck would keep driving after Alt+Tab. */
export function useKeyboardInput() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.code in KEY_MAP) || isTextField(e.target)) return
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
