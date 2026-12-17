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
  /** Forks and carried load ignore the floor: the mast model keeps them above it. */
  forks: interactionGroups(FORKS, [STRUCTURE, PALLET]),
  pallet: interactionGroups(PALLET),
  /** Touches nothing. Safer than disabling a collider, which leaves stale contacts and masses in Rapier. */
  none: 0,
  /** Ray looking for something to put a load on. */
  supportProbe: interactionGroups(PALLET, [FLOOR, STRUCTURE, PALLET]),
}
