/** Phase 0 placeholder truck. Metres, kilograms. Body origin is on the ground, +Z is forward. */
export const TRUCK = {
  mass: 3000,
  /** Low, like a counterbalanced truck: keeps the box from tipping in turns. */
  centerOfMassY: 0.45,
  body: { width: 1.1, height: 1.4, length: 2.4, groundClearance: 0.15 },
  wheel: { radius: 0.3, halfWidth: 0.1 },
  halfTrack: 0.55,
  wheelbase: 1.5,
  maxSteerAngle: (50 * Math.PI) / 180,
  /** rad/s */
  steerRate: 1.8,
  /** m/s² */
  brakeDeceleration: 4,
  /** m/s², caps the steering angle as speed rises */
  maxLateralAcceleration: 3,
  suspension: { travel: 0.2, restCompression: 0.03, dampingRatio: 0.7 },
} as const
