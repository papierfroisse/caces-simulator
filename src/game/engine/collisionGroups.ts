import { interactionGroups } from '@react-three/rapier'

const FLOOR = 0
const STRUCTURE = 1
const TRUCK = 2
const FORKS = 3
const PALLET = 4

export const GROUPS = {
  floor: interactionGroups(FLOOR),
  structure: interactionGroups(STRUCTURE),
  truck: interactionGroups(TRUCK),
  /** Forks and the load they carry, as part of the truck. The mast model keeps them above the floor. */
  forks: interactionGroups(FORKS, [STRUCTURE, PALLET]),
  pallet: interactionGroups(PALLET),
  /** Touches nothing. Safer than disabling a collider, which leaves stale contacts and masses in Rapier. */
  none: 0,
  /** What stops the blades, or a load going up */
  probeSolid: interactionGroups(FORKS, [STRUCTURE, PALLET]),
  /** What a load can be set down on */
  probeSupport: interactionGroups(FORKS, [FLOOR, STRUCTURE, PALLET]),
}
