import { useEffect } from 'react'
import { useGameStore } from '../../store/useGameStore'
import { isTextField } from './keyboard'
import { startHorn, stopHorn } from '../engine/horn'

/** One-shot keys of the driver's station: contact, parking brake, belt, horn, camera. */
export function useStationKeys() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey) return
      const s = useGameStore.getState()
      if (e.code === 'F2') {
        e.preventDefault()
        s.toggleDebugPanel()
      }
      if (isTextField(e.target)) return
      if (e.code === 'KeyH' && s.phase !== 'menu' && s.keyOn && !s.defects.includes('horn-dead')) startHorn()
      if (e.code === 'Escape' && s.phase !== 'menu') {
        s.returnToMenu()
        return
      }
      if (s.phase !== 'driving') return
      if (e.key === 'Shift') s.setCreep(true)
      if (e.code === 'Backspace') s.restart()
      if (s.tipped) return
      if (e.code === 'KeyK') s.toggleKey()
      if (e.code === 'KeyP') s.toggleParkingBrake()
      if (e.code === 'KeyB') s.toggleSeatBelt()
      if (e.code === 'KeyC') s.cycleCamera()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') stopHorn()
      if (e.key === 'Shift') useGameStore.getState().setCreep(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    const onBlur = () => {
      stopHorn()
      useGameStore.getState().setCreep(false)
    }
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      stopHorn()
    }
  }, [])
}
