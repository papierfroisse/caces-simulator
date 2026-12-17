import { useRef } from 'react'
import { Physics } from '@react-three/rapier'
import { TimeControl } from 'ecctrl/time'
import type { EcctrlVehicleHandle } from 'ecctrl/vehicle'
import { useGameStore } from '../../store/useGameStore'
import { FollowCamera } from '../camera/FollowCamera'
import { useKeyboardInput } from '../input/keyboard'
import { Truck } from '../vehicle/Truck'
import { Lighting } from '../world/Lighting'
import { Warehouse } from '../world/Warehouse'

/**
 * Frame order follows mount order: truck forces -> physics step -> camera.
 *
 * ecctrl applies its impulses once per rendered frame, so physics must step exactly once
 * per frame too ("vary"). A fixed step would make the truck faster on high refresh screens.
 * TimeControl does the stepping and caps it, so coming back to the tab cannot blow it up.
 */
export function GameScene() {
  const truck = useRef<EcctrlVehicleHandle>(null)
  const debugPhysics = useGameStore((s) => s.settings.debugPhysics)
  useKeyboardInput()

  return (
    <>
      <Lighting />
      <Physics paused timeStep="vary" debug={debugPhysics}>
        <Warehouse />
        <Truck ref={truck} />
        <TimeControl maxDelta={1 / 30} />
        <FollowCamera target={truck} />
      </Physics>
    </>
  )
}
