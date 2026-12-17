/** Cat. 5 Reach Truck dimensions (VDI 2198 reference: 1.6 t electric reach truck, 6.3 m triplex mast). */
export const REACH_SPEC = {
  width: 1.26,
  maxLift: 6.3,
  maxReach: 0.72,
  forkLength: 1.15,
  forkWidth: 0.1,
  forkThickness: 0.04,
  forkHalfSpread: 0.2,
  loweredTop: 0.06,
  /** Base Z of the fork face when mast is fully retracted */
  retractedFaceZ: 0.36,
} as const
