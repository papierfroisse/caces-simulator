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
  /** Forks as part of the truck: they stop it against a wall or a rack. The mast model keeps them above the floor. */
  forks: interactionGroups(FORKS, [STRUCTURE]),
  /** Forks as seen by the loads: moved along with the truck, they carry and push by contact only. */
  forkSurface: interactionGroups(FORKS, [PALLET]),
  pallet: interactionGroups(PALLET),
  /** Touches nothing. Safer than disabling a collider, which leaves stale contacts and masses in Rapier. */
  none: 0,
  /** What would stop the blades on their way down. Up, only the racks: a load is meant to be lifted. */
  probeBelow: interactionGroups(FORKS, [STRUCTURE, PALLET]),
  probeStructure: interactionGroups(FORKS, [STRUCTURE]),
}
