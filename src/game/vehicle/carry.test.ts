import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { PALLET } from '../world/palletSpec'
import { flatten, restingOnForks, slope } from './carry'

it('a lifted pallet lies on the blades by the underside of its deck', () => {
  const seat = restingOnForks({ x: 0.02, y: -0.08, z: 0.65, yaw: 0.03 }, new Matrix4())
  const deck = new Vector3(0, PALLET.entryTop, 0).applyMatrix4(seat)
  expect(deck.y).toBeCloseTo(0)
  expect(deck.x).toBeCloseTo(0.02)
  expect(deck.z).toBeCloseTo(0.65)
})

it('flattening keeps the place and the heading', () => {
  const q = new Quaternion().setFromEuler(new Euler(0.02, 2.5, 0, 'YXZ'))
  const pose = new Matrix4().compose(new Vector3(1, 2, 3), q, new Vector3(1, 1, 1))
  expect(slope(pose)).toBeCloseTo(0.02)
  flatten(pose)
  expect(slope(pose)).toBeCloseTo(0)
  expect(new Vector3().setFromMatrixPosition(pose).toArray()).toEqual([1, 2, 3])
  expect(Math.atan2(pose.elements[8], pose.elements[10])).toBeCloseTo(2.5)
})
