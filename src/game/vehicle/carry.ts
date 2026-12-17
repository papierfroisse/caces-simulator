import type { RapierContext } from '@react-three/rapier'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { GROUPS } from '../engine/collisionGroups'
import { goodsHeight, PALLET, type PalletConfig } from '../world/palletSpec'
import type { PalletInForkFrame } from './engagement'

/** Forks closer to level than this go in and out of a pallet without catching the wood, rad. */
export const LEVEL_TOLERANCE = (1.5 * Math.PI) / 180
/** m, shaved off the sides so that what merely touches the load does not count as being under it */
const SIDE_MARGIN = 0.01
const SLICE = 0.005
/** How far above the underside the probe starts, so that it sees what the load has just sunk into */
const PROBE_RISE = 0.1
const PROBE_REACH = 0.5
/** Largest gap under a quarter of the pallet that is still resting on something, m */
const SUPPORT_GAP = 0.03

export const loadHeight = (config: PalletConfig) => PALLET.height + goodsHeight(config)

/** Pose of a carried pallet in the fork frame: lying flat on the blades, where it was when they took it. */
export const restingOnForks = ({ x, z, yaw }: PalletInForkFrame, out: Matrix4) =>
  out.makeRotationY(yaw).setPosition(x, -PALLET.entryTop, z)

const at = new Vector3()
const turn = new Quaternion()
const ignored = new Vector3()

/** Looks for what is under or above a pallet, with whole surfaces rather than rays: a beam is only 5 cm deep. */
export class LoadProbe {
  private readonly world: RapierContext['world']
  private readonly whole
  private readonly quarter

  constructor(rapier: RapierContext['rapier'], world: RapierContext['world']) {
    this.world = world
    this.whole = new rapier.Cuboid(PALLET.width / 2 - SIDE_MARGIN, SLICE, PALLET.length / 2 - SIDE_MARGIN)
    this.quarter = new rapier.Cuboid(PALLET.width / 4 - SIDE_MARGIN, SLICE, PALLET.length / 4 - SIDE_MARGIN)
  }

  private cast(shape: LoadProbe['whole'], pose: Matrix4, x: number, y: number, z: number, way: 1 | -1, groups: number) {
    pose.decompose(ignored, turn, ignored)
    at.set(x, y, z).applyMatrix4(pose)
    const hit = this.world.castShape(at, turn, { x: 0, y: way, z: 0 }, shape, 0, PROBE_REACH, false, undefined, groups)
    return hit ? hit.time_of_impact : PROBE_REACH
  }

  /** Free height under the pallet. Negative when that pose would sink into something. */
  below(pose: Matrix4): number {
    return this.cast(this.whole, pose, 0, SLICE + PROBE_RISE, 0, -1, GROUPS.probeSupport) - PROBE_RISE
  }

  above(pose: Matrix4, height: number): number {
    return this.cast(this.whole, pose, 0, height - SLICE, 0, 1, GROUPS.probeSolid)
  }

  /** Each quarter of the pallet must rest on something: the floor, both beams of a rack, or another load. */
  isSupported(pose: Matrix4): boolean {
    return [-1, 1].every((i) =>
      [-1, 1].every((k) => {
        const gap = this.cast(this.quarter, pose, (i * PALLET.width) / 4, SLICE + PROBE_RISE, (k * PALLET.length) / 4, -1, GROUPS.probeSupport)
        return gap - PROBE_RISE < SUPPORT_GAP
      }),
    )
  }
}

/** Same place and same heading, but level: how the pallet will lie once let go. */
export function flatten(pose: Matrix4): Matrix4 {
  pose.decompose(at, turn, ignored)
  return pose.makeRotationY(2 * Math.atan2(turn.y, turn.w)).setPosition(at)
}

/** Angle between the pallet and the horizontal, rad. */
export const slope = (pose: Matrix4) => Math.acos(Math.min(1, pose.elements[5]))
