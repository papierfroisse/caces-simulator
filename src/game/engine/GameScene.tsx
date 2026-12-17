import { useEffect, useRef } from 'react'
import { Physics } from '@react-three/rapier'
import { TimeControl } from 'ecctrl/time'
import { useGameStore } from '../../store/useGameStore'
import { CameraRig } from '../camera/CameraRig'
import { useKeyboardInput } from '../input/keyboard'
import { useStationKeys } from '../input/useStationKeys'
import { Truck } from '../vehicle/Truck'
import { createTruckRig, type TruckRig } from '../vehicle/truckRig'
import { Lighting } from '../world/Lighting'
import { Pallets } from '../world/Pallets'
import { Warehouse } from '../world/Warehouse'
import { MAX_STEP } from './clock'

/**
 * Frame order follows mount order: truck forces -> physics step -> camera.
 *
 * ecctrl applies its impulses once per rendered frame, so physics must step exactly once
 * per frame too ("vary"). A fixed step would make the truck faster on high refresh screens.
 * TimeControl does the stepping and caps it, so coming back to the tab cannot blow it up.
 */
export function GameScene() {
  const rigRef = useRef<TruckRig>(null!)
  rigRef.current ??= createTruckRig()
  const debugPhysics = useGameStore((s) => s.settings.debugPhysics)
  useKeyboardInput()
  useStationKeys()

  // Lets automated checks read the simulation, in development only.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __caces: { rig: rigRef, store: useGameStore } })
  }, [])

  return (
    <>
      <Lighting rigRef={rigRef} />
      <Physics paused timeStep="vary" debug={debugPhysics}>
        <Warehouse />
        <Pallets rigRef={rigRef} />
        <Truck rigRef={rigRef} />
        <TimeControl maxDelta={MAX_STEP} />
        <CameraRig rigRef={rigRef} />
      </Physics>
    </>
  )
}
