import { box, cylinder, merge, mirrored, pin, roundedBox, sideProfile, tube } from '../../engine/geometry'
import { FORKS, MAST } from '../truckSpec'

const OUTER_X = 0.33
const INNER_X = 0.265
const MAST_Z = 1.1
const { loweredHeight } = MAST

/** Rolled steel channel: web plus two flanges turned inwards. */
const channel = (side: 1 | -1, x: number, bottom: number, top: number, depth: number) => {
  const h = top - bottom
  const y = (top + bottom) / 2
  return [
    box([0.016, h, depth], [side * x, y, MAST_Z]),
    box([0.055, h, 0.018], [side * (x - 0.03), y, MAST_Z + depth / 2 - 0.009]),
    box([0.055, h, 0.018], [side * (x - 0.03), y, MAST_Z - depth / 2 + 0.009]),
  ]
}

/** Fixed stage, hinged on the drive axle. Coordinates are the truck's, mast vertical. */
export const buildOuterMast = () => ({
  darkPaint: merge([
    ...mirrored((s) => channel(s, OUTER_X, 0.09, loweredHeight, 0.15)),
    box([0.7, 0.1, 0.03], [0, loweredHeight - 0.07, MAST_Z - 0.09]),
    box([0.7, 0.14, 0.03], [0, 0.62, MAST_Z - 0.09]),
    box([0.7, 0.12, 0.05], [0, 0.17, MAST_Z - 0.07]),
    ...mirrored((s) => box([0.05, 0.12, 0.08], [s * 0.25, 0.68, MAST_Z - 0.1])),
  ]),
  /** Lift cylinder barrels, behind the channels */
  cylinder: merge(mirrored((s) => [cylinder(0.034, 1.72, [s * 0.235, 1.0, MAST_Z - 0.07]), cylinder(0.041, 0.05, [s * 0.235, 1.85, MAST_Z - 0.07])])),
  rubber: merge([
    // Hydraulic supply hoses, from the chassis to the cylinder feet and up the mast
    ...mirrored((s) => tube([[s * 0.1, 0.5, 0.9], [s * 0.12, 0.34, 0.98], [s * 0.18, 0.22, 1.0], [s * 0.235, 0.24, MAST_Z - 0.07]], 0.011, 24)),
    tube([[0.05, 0.5, 0.92], [0.08, 0.55, 0.98], [0.1, 0.8, 1.02], [0.1, 1.25, 1.03]], 0.01, 30),
    tube([[0.08, 0.5, 0.92], [0.11, 0.55, 0.97], [0.13, 0.8, 1.02], [0.13, 1.25, 1.03]], 0.01, 30),
  ]),
})

/** Sliding stage: rises at about half the carriage speed. */
export const buildInnerMast = () => ({
  darkPaint: merge([
    ...mirrored((s) => channel(s, INNER_X, 0.11, loweredHeight - 0.015, 0.12)),
    box([0.56, 0.09, 0.03], [0, loweredHeight - 0.065, MAST_Z - 0.04]),
    box([0.56, 0.1, 0.03], [0, 0.2, MAST_Z - 0.04]),
  ]),
  /** Cylinder rods: mostly hidden in the barrels until the mast rises */
  chrome: merge(mirrored((s) => cylinder(0.021, 1.95, [s * 0.235, 1.16, MAST_Z - 0.07]))),
  steel: merge([
    pin(0.012, 0.5, [0, PULLEY_Y, MAST_Z]),
    ...mirrored((s) => pin(0.052, 0.03, [s * CHAIN_X, PULLEY_Y, MAST_Z])),
    ...mirrored((s) => pin(0.045, 0.02, [s * HOSE_X, PULLEY_Y, MAST_Z])),
    ...mirrored((s) => box([0.02, 0.05, 0.05], [s * 0.235, loweredHeight - 0.06, MAST_Z - 0.06])),
  ]),
})

export const PULLEY_Y = loweredHeight - 0.13
export const CHAIN_X = 0.14
export const HOSE_X = 0.06
/** Front run of chains and hoses, from the pulleys down to the carriage. */
export const CHAIN_FRONT_Z = MAST_Z + 0.052
/** Rear run, from the pulleys down to the anchor on the fixed stage. */
export const CHAIN_REAR_Z = MAST_Z - 0.052
export const CHAIN_ANCHOR_Y = 1.25
/** Where chains and hoses meet the carriage, above the fork blades. */
export const CARRIAGE_HOOK_Y = 0.36

/** Fork carriage (class 2A) and load backrest. Origin: fork heel, top of the blades. */
export const buildCarriage = () => {
  const z = -0.056
  const backrestTop = 1.2
  return {
    darkPaint: merge([
      box([FORKS.carriageWidth, 0.1, 0.03], [0, 0.35, z]),
      box([FORKS.carriageWidth, 0.1, 0.03], [0, 0.04, z]),
      ...mirrored((s) => [
        box([0.02, 0.42, 0.13], [s * 0.2, 0.2, z - 0.07]),
        box([0.03, 0.36, 0.028], [s * 0.45, 0.2, z]),
        box([0.03, backrestTop - 0.36, 0.028], [s * 0.515, (backrestTop + 0.36) / 2, z]),
      ]),
      box([1.06, 0.035, 0.028], [0, backrestTop, z]),
      ...[-0.32, -0.16, 0, 0.16, 0.32].map((x) => box([0.018, backrestTop - 0.38, 0.02], [x, (backrestTop + 0.38) / 2, z])),
    ]),
    steel: merge(mirrored((s) => [pin(0.04, 0.03, [s * 0.215, 0.32, -0.19]), pin(0.04, 0.03, [s * 0.215, 0.08, -0.19])])),
  }
}

/** One fork arm with its tapered blade. Origin: heel, top of the blade. */
export const buildFork = () =>
  merge([
    sideProfile(
      [
        [-0.04, 0.46],
        [0, 0.46],
        [0, 0.012],
        [0.012, 0],
        [FORKS.length - 0.01, 0],
        [FORKS.length, -0.004],
        [FORKS.length - 0.005, -0.011],
        [FORKS.length * 0.55, -FORKS.thickness],
        [-0.025, -FORKS.thickness],
        [-0.04, -0.025],
      ],
      FORKS.width,
      0.002,
    ),
    box([FORKS.width * 0.9, 0.03, 0.035], [0, 0.415, -0.055]),
  ])

/** Locking pin on top of each fork arm, engaged in the carriage notch. */
export const buildForkLock = () => merge([cylinder(0.011, 0.07, [0, 0.47, -0.035]), roundedBox([0.04, 0.018, 0.026], 0.005, [0, 0.51, -0.035])])
