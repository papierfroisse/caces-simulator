import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { TimeControl } from 'ecctrl/time'
import { useGameStore } from '../../store/useGameStore'
import { CameraRig } from '../camera/CameraRig'
import { useKeyboardInput } from '../input/keyboard'
import { useStationKeys } from '../input/useStationKeys'
import { OrderPicker } from '../vehicle/OrderPicker'
import { ReachTruck } from '../vehicle/ReachTruck'
import { Truck } from '../vehicle/Truck'
import { createTruckRig, type TruckRig } from '../vehicle/truckRig'
import { START } from '../world/layout'
import { AiTraffic } from '../world/AiTraffic'
import { Lighting } from '../world/Lighting'
import { Loads } from '../world/Loads'
import { MissionMarkers } from '../world/MissionMarkers'
import { PostEffects } from '../world/PostEffects'
import { Racks } from '../world/Racks'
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
  const vehicleType = useGameStore((s) => s.vehicleType)
  const getThree = useThree((s) => s.get)
  useKeyboardInput()
  useStationKeys()

  // Lets automated checks read the simulation, in development only.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __caces: { rig: rigRef, store: useGameStore, three: getThree, start: START } })
  }, [getThree])

  return (
    <>
      <Lighting rigRef={rigRef} />
      <Physics paused timeStep="vary" numSolverIterations={8} debug={debugPhysics}>
        <Warehouse />
        <Racks rigRef={rigRef} />
        <Loads rigRef={rigRef} />
        <MissionMarkers />
        <AiTraffic />
        {vehicleType === 'cat1a' ? (
          <OrderPicker rigRef={rigRef} />
        ) : vehicleType === 'cat5' ? (
          <ReachTruck rigRef={rigRef} />
        ) : (
          <Truck rigRef={rigRef} />
        )}
        <TimeControl maxDelta={MAX_STEP} />
        <CameraRig rigRef={rigRef} />
      </Physics>
      <PostEffects />
    </>
  )
}
