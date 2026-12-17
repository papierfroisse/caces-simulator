/**
 * 2.5 t electric counterbalance truck (R489 category 3), modelled after a Toyota Traigo 80.
 * Metres, kilograms, radians. Body origin: on the ground, midway between the axles.
 * +Z is forward, +X is the driver's left.
 *
 * [T] Toyota Traigo 80 brochure, model 8FBMT25.
 * [VDI] not in that brochure: taken from the VDI 2198 sheet of a comparable truck (Yale ERP25VLL).
 * The others are estimates or gameplay choices.
 */
const deg = (d: number) => (d * Math.PI) / 180

const WHEELBASE = 1.75 // [VDI]
const FRONT_AXLE_Z = WHEELBASE / 2
const FORK_FACE_Z = FRONT_AXLE_Z + 0.419 // [VDI] load distance x

export const TRUCK = {
  mass: 4280, // [VDI] with battery
  ratedCapacity: 2500, // [VDI] at 500 mm load centre
  /** Estimated: counterweight and battery sit low. */
  centerOfMass: { y: 0.5, z: 0 }, // [VDI] axle loads are 2144 / 2135 kg, so centred in z
  /**
   * Estimated squared radii of gyration, m². Roll must stay well above centerOfMass.y²:
   * below that, ecctrl's tyre corrections overshoot and the parked truck starts to wander.
   */
  gyration: { pitch: 0.75, yaw: 0.6, roll: 0.35 },
  wheelbase: WHEELBASE,
  frontAxleZ: FRONT_AXLE_Z,
  rearZ: FORK_FACE_Z - 2.48, // [VDI] same sheet as the wheelbase, length to fork face l2
  width: 1.195, // [T]
  guardHeight: 2.215, // [T]
  frontWheel: { radius: 0.292, width: 0.25, halfTrack: 0.469 }, // [VDI] 23x10-12
  rearWheel: { radius: 0.229, width: 0.178, halfTrack: 0.496 }, // [VDI] 18x7-8
  /** Derived from the 189 mm inner turning radius [VDI]: turning centre on the front axle line. */
  maxSteerAngle: Math.atan(WHEELBASE / (0.189 + 1.195 / 2)),
  /** rad/s */
  steerRate: 1.8,
  /** m/s² */
  brakeDeceleration: 4,
  /**
   * m/s², caps the steering angle as speed rises: a key is all or nothing, a steering wheel is not.
   * High enough to throw a load off the forks, or to tip the truck over with the forks raised.
   */
  maxLateralAcceleration: 4.2,
  /** rad, estimate. The rear axle pivots at its centre, so the truck stands on three points. */
  axleOscillation: deg(3.5),
  /** Solid tyres: short and stiff. */
  suspension: { travel: 0.12, restCompression: 0.03, dampingRatio: 0.5 },
} as const

export const MAST = {
  pivot: { y: 0.3, z: 1.02 },
  loweredHeight: 2.195, // [VDI] h1
  extendedHeight: 3.956, // [VDI] h4
  maxLift: 3.35, // [VDI] h3
  /** Carriage travel before the inner stage starts to rise. [VDI] */
  freeLift: 0.1,
  tiltForward: deg(5), // [VDI]
  tiltBack: deg(5), // [VDI]
  tiltSpeed: deg(4),
  liftSpeed: { laden: 0.46, unladen: 0.63 }, // [T]
  lowerSpeed: { laden: 0.57, unladen: 0.51 }, // [VDI]
  /** kg going up with the forks, estimate: carriage, fork arms, and half of the inner stage, which rises half as fast. */
  movingMass: 450,
  /** m/s², hydraulic ramp-up */
  liftAcceleration: 1.5,
} as const

export const FORKS = {
  faceZ: FORK_FACE_Z,
  length: 1.2, // option on the data sheet, full depth of a Euro pallet
  width: 0.1, // [VDI]
  thickness: 0.04, // [VDI]
  /** Each fork sits in the middle of a Euro pallet opening. */
  halfSpread: 0.186,
  /** Height of the blade's upper face when fully lowered. */
  loweredTop: 0.07,
  carriageWidth: 1.067, // [VDI]
} as const

export const BATTERY = {
  capacityKwh: (80 * 560) / 1000, // [T] 80 V, 560 Ah
  /** INRS ED 766 § 2.8: never discharge a battery beyond 80 % of its capacity. */
  minCharge: 0.2,
} as const
