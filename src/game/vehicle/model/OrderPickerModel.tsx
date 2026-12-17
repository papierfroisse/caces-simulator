import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  CanvasTexture,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SRGBColorSpace,
  type BufferGeometry,
  type Group,
} from 'three'
import { useGameStore } from '../../../store/useGameStore'
import { box, cylinder, merge, mirrored, pin, roundedBox, sideProfile, tube } from '../../engine/geometry'
import { cardboardTexture, woodTexture } from '../../engine/textures'
import { CARTON, cartonPositions, PALLET, WOOD_PIECES } from '../../world/palletSpec'
import { totalPickedCartons } from '../../wms/pickingOrders'
import type { TruckRig } from '../truckRig'
import { materials } from './materials'

// ── Shared materials ──────────────────────────────────────────────────────────

const woodMat = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 })
const cartonMat = new MeshStandardMaterial({ map: cardboardTexture(), roughness: 0.92 })
const wrapFilmMat = new MeshPhysicalMaterial({
  color: '#f2f8ff',
  transparent: true,
  opacity: 0.24,
  roughness: 0.08,
  clearcoat: 1,
  reflectivity: 0.9,
  depthWrite: false,
})
const ssccLabelMat = new MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.55 })

/** Polyurethane orange/amber material for tandem fork load rollers. */
const polyurethaneMat = new MeshPhysicalMaterial({
  color: '#f07c12',
  roughness: 0.34,
  clearcoat: 0.45,
  clearcoatRoughness: 0.3,
})

/** Emissive white LED daytime running light bar across the front nose. */
const drlMat = new MeshStandardMaterial({
  color: '#ffffff',
  emissive: '#e8f4ff',
  emissiveIntensity: 2.2,
  roughness: 0.15,
})

/** Industrial red for emergency-stop mushroom button and rear safety reflectors. */
const eStopMat = new MeshStandardMaterial({
  color: '#d92218',
  emissive: '#5a0804',
  emissiveIntensity: 0.35,
  roughness: 0.38,
})

/** Procedural backlit WMS terminal screen (generic industrial UI, zero brand names). */
function createWmsScreenMaterial(): MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new MeshStandardMaterial({ color: '#0f253a', emissive: '#1e6aa8', emissiveIntensity: 0.9, roughness: 0.25 })
  }
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  if (ctx) {
    // Deep industrial slate background
    ctx.fillStyle = '#0b1826'
    ctx.fillRect(0, 0, 320, 220)

    // Top status header bar
    ctx.fillStyle = '#155fa0'
    ctx.fillRect(0, 0, 320, 34)
    ctx.fillStyle = '#eaf4ff'
    ctx.font = 'bold 15px monospace'
    ctx.fillText('WMS TERMINAL • CAT 1A', 12, 22)

    // Wi-Fi & battery icon blocks on top right
    ctx.fillStyle = '#5ee38a'
    ctx.fillRect(274, 10, 32, 14)
    ctx.fillStyle = '#0b1826'
    ctx.fillRect(298, 12, 6, 10)

    // Active pick location card
    ctx.fillStyle = '#13283d'
    ctx.fillRect(12, 46, 296, 62)
    ctx.fillStyle = '#3ca4ff'
    ctx.fillRect(12, 46, 6, 62)
    ctx.fillStyle = '#8ab6d8'
    ctx.font = 'bold 12px monospace'
    ctx.fillText('EMPLACEMENT ACTIF', 28, 66)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px monospace'
    ctx.fillText('ALLÉE B • 04-12', 28, 96)

    // Progress bar & quantity badges
    ctx.fillStyle = '#16314a'
    ctx.fillRect(12, 122, 296, 22)
    ctx.fillStyle = '#28c76f'
    ctx.fillRect(12, 122, 196, 22)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 13px monospace'
    ctx.fillText('PRÉPARATION EN COURS', 22, 138)

    // Bottom barcode & action softkeys
    ctx.fillStyle = '#dbe7f3'
    for (let i = 0; i < 24; i++) {
      const w = i % 3 === 0 ? 4 : 2
      ctx.fillRect(16 + i * 7, 160, w, 26)
    }
    ctx.fillStyle = '#1f4a73'
    ctx.fillRect(198, 158, 110, 32)
    ctx.fillStyle = '#7ad4ff'
    ctx.font = 'bold 14px monospace'
    ctx.fillText('[F] SCAN OK', 208, 179)

    // Bottom subtle divider
    ctx.fillStyle = '#1d3a54'
    ctx.fillRect(0, 202, 320, 18)
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: '#ffffff',
    emissiveIntensity: 0.78,
    roughness: 0.25,
  })
}

const wmsScreenMat = createWmsScreenMaterial()

// ── Pallet & carton geometries ────────────────────────────────────────────────

const palletGeo = merge(WOOD_PIECES.map(({ size, at }) => box(size, at)))
const cartonGeo = roundedBox([CARTON.size - 0.012, CARTON.height - 0.006, CARTON.size - 0.012], 0.008, [0, 0, 0], undefined, 1)

// ── Procedural Cat. 1A Order Picker geometry builders ─────────────────────────
// Coordinate convention: +Z forward (drive hood), -Z rear (trailing forks),
// +Y up (ground at y = 0), +X left, -X right.
// VDI 2198 reference: width 0.78 m, hood z = 0.50..1.16, platform y = 0.135 (z = -0.05..0.50),
// backrest z = -0.10, forks z = -0.22..-1.46 (top y = 0.095).

/** Sculpted tapered front drive hood + console cowl + rear hip-guard fairings (industrial orange). */
function buildPaintBody(): BufferGeometry {
  // Main swooping front drive hood profile (z = 0.50 to 1.16, width 0.78 m)
  const hood = new Shape()
  hood.moveTo(0.50, 0.25)
  hood.lineTo(1.13, 0.25)
  hood.quadraticCurveTo(1.165, 0.28, 1.16, 0.44)
  hood.lineTo(1.15, 0.55)
  hood.quadraticCurveTo(1.13, 0.67, 1.02, 0.71)
  hood.lineTo(0.76, 0.78)
  hood.quadraticCurveTo(0.68, 0.80, 0.63, 0.90)
  hood.lineTo(0.54, 0.90)
  hood.quadraticCurveTo(0.50, 0.89, 0.50, 0.82)
  hood.closePath()

  // Raised sculpted center hood tier (automotive-style multi-tiered front paneling)
  const hoodCrest = new Shape()
  hoodCrest.moveTo(0.64, 0.72)
  hoodCrest.lineTo(1.10, 0.61)
  hoodCrest.quadraticCurveTo(1.14, 0.62, 1.12, 0.67)
  hoodCrest.lineTo(1.01, 0.735)
  hoodCrest.lineTo(0.74, 0.81)
  hoodCrest.lineTo(0.64, 0.81)
  hoodCrest.closePath()

  // Rear hip-guard outer fairings flanking the backrest (z = -0.19 to 0.03)
  const hipGuard = new Shape()
  hipGuard.moveTo(-0.19, 0.22)
  hipGuard.lineTo(0.02, 0.22)
  hipGuard.quadraticCurveTo(0.05, 0.24, 0.03, 0.46)
  hipGuard.quadraticCurveTo(0.01, 0.66, -0.05, 0.74)
  hipGuard.lineTo(-0.17, 0.74)
  hipGuard.quadraticCurveTo(-0.19, 0.73, -0.19, 0.68)
  hipGuard.closePath()

  return merge([
    sideProfile(hood, 0.78, 0.045),
    sideProfile(hoodCrest, 0.48, 0.025),
    // Upper operator console cowl
    roundedBox([0.42, 0.22, 0.22], 0.038, [0, 0.90, 0.64], [-0.26, 0, 0]),
    // Sculpted side cheeks along front of standing well
    ...mirrored((s) => roundedBox([0.06, 0.36, 0.14], 0.02, [s * 0.36, 0.42, 0.50])),
    // Sculpted rear hip-guard shells on both sides of the backrest
    ...mirrored((s) => sideProfile(hipGuard, 0.075, 0.018, s * 0.352)),
    // Rear battery/chassis upper cross-trim behind backrest
    roundedBox([0.74, 0.18, 0.09], 0.022, [0, 0.50, -0.165]),
  ])
}

/** Anthracite lower skirt, chassis frame, tubular front guard bar, load backrest grille, WMS arm & beacon mast. */
function buildDarkPaintBody(): BufferGeometry {
  // Lower drive-unit side skirts wrapping down to y = 0.05 (leaving central wheel well underneath)
  const lowerSkirt = new Shape()
  lowerSkirt.moveTo(0.47, 0.05)
  lowerSkirt.lineTo(1.13, 0.05)
  lowerSkirt.quadraticCurveTo(1.155, 0.07, 1.155, 0.16)
  lowerSkirt.lineTo(1.145, 0.27)
  lowerSkirt.lineTo(0.47, 0.27)
  lowerSkirt.closePath()

  // Continuous bent tubular black front safety guard bar (y = 1.16, z = 0.78)
  const frontGuardBar = tube(
    [
      [0.35, 0.75, 0.78],
      [0.35, 1.08, 0.78],
      [0.34, 1.145, 0.78],
      [0.29, 1.16, 0.78],
      [0.0, 1.16, 0.78],
      [-0.29, 1.16, 0.78],
      [-0.34, 1.145, 0.78],
      [-0.35, 1.08, 0.78],
      [-0.35, 0.75, 0.78],
    ],
    0.019,
    48,
    0.25,
  )

  // Angled forward brace struts for the safety guard bar
  const guardBraces = mirrored((s) =>
    tube(
      [
        [s * 0.345, 1.01, 0.78],
        [s * 0.335, 0.86, 0.88],
        [s * 0.32, 0.72, 0.96],
      ],
      0.014,
      16,
      0.2,
    ),
  )

  // Side grab rails for safe walk-through entry
  const grabRails = mirrored((s) =>
    tube(
      [
        [s * 0.355, 0.60, 0.50],
        [s * 0.355, 0.84, 0.54],
        [s * 0.355, 1.02, 0.66],
        [s * 0.35, 1.06, 0.77],
      ],
      0.015,
      20,
      0.3,
    ),
  )

  // Articulated metal RAM-style arm holding the WMS terminal (mounted right of center on guard bar)
  const wmsArm = [
    pin(0.026, 0.055, [-0.21, 1.16, 0.78], 14),
    tube(
      [
        [-0.21, 1.16, 0.78],
        [-0.21, 1.185, 0.735],
        [-0.20, 1.205, 0.695],
      ],
      0.013,
      14,
      0.2,
    ),
    box([0.07, 0.07, 0.012], [-0.20, 1.205, 0.688], [0.34, -0.22, 0]),
  ]

  // Steel load backrest guard grille (z = -0.205, separating operator from rear pallet)
  const loadBackrestGrille = [
    // Outer vertical posts
    ...mirrored((s) => box([0.032, 0.94, 0.032], [s * 0.365, 0.68, -0.205])),
    // Top, middle, and lower crossbars
    roundedBox([0.76, 0.036, 0.034], 0.008, [0, 1.15, -0.205], undefined, 2),
    box([0.73, 0.03, 0.024], [0, 0.74, -0.205]),
    box([0.74, 0.14, 0.038], [0, 0.24, -0.205]),
    // 5 vertical guard pickets
    ...[-0.24, -0.12, 0, 0.12, 0.24].map((x) => box([0.018, 0.86, 0.018], [x, 0.71, -0.205])),
    // 2 upper horizontal reinforcement bars
    box([0.72, 0.018, 0.018], [0, 0.96, -0.205]),
    box([0.72, 0.018, 0.018], [0, 0.50, -0.205]),
  ]

  // Front-left antenna / beacon mast & strobe housing collar
  const beaconMast = [
    cylinder(0.032, 0.024, [0.31, 0.85, 0.90], undefined, 14),
    cylinder(0.014, 0.48, [0.31, 1.10, 0.90], undefined, 12),
    cylinder(0.056, 0.036, [0.31, 1.35, 0.90], undefined, 16),
    // Protective top rim cap on the beacon
    cylinder(0.044, 0.012, [0.31, 1.448, 0.90], undefined, 16),
  ]

  return merge([
    // Left and right lower chassis skirts (creating a real recessed central wheel well)
    ...mirrored((s) => sideProfile(lowerSkirt, 0.24, 0.02, s * 0.27)),
    // Front lower apron bridging between skirts ahead of the drive wheel
    box([0.36, 0.18, 0.12], [0, 0.17, 1.07]),
    // Rear lower bridge behind the drive wheel
    box([0.36, 0.18, 0.14], [0, 0.17, 0.54]),
    // Recessed front nose DRL bezel
    roundedBox([0.66, 0.11, 0.06], 0.018, [0, 0.52, 1.135], [-0.14, 0, 0], 2),
    // Standing platform structural under-deck & beveled side entry sills
    box([0.72, 0.065, 0.56], [0, 0.092, 0.22]),
    ...mirrored((s) => roundedBox([0.06, 0.065, 0.48], 0.014, [s * 0.362, 0.095, 0.22], undefined, 2)),
    // Rear structural bulkhead under backrest
    box([0.74, 0.44, 0.16], [0, 0.32, -0.14]),
    // Front guard bar, braces, grab rails
    frontGuardBar,
    ...guardBraces,
    ...grabRails,
    ...wmsArm,
    ...loadBackrestGrille,
    ...beaconMast,
  ])
}

/** Matte dark charcoal plastics: side cooling vents, console fascia, A4 clipboard, WMS housing & scanner holster. */
function buildPlasticDetails(): BufferGeometry {
  // Recessed side cooling vents with slanted louver slats on both flanks of the drive hood
  const sideVents = mirrored((s) => [
    roundedBox([0.024, 0.155, 0.27], 0.008, [s * 0.382, 0.47, 0.85], undefined, 2),
    ...Array.from({ length: 4 }, (_, i) =>
      box([0.028, 0.013, 0.23], [s * 0.388, 0.415 + i * 0.036, 0.85], [0, 0, s * 0.34]),
    ),
  ])

  // Upper hood storage recess / small-parts tray
  const hoodTray = roundedBox([0.50, 0.032, 0.22], 0.012, [0, 0.765, 0.92], [0.22, 0, 0], 2)

  // Operator console fascia & steering column shroud
  const consolePod = [
    // Operator console fascia & steering column shroud
    roundedBox([0.36, 0.16, 0.09], 0.02, [0, 0.965, 0.59], [-0.42, 0, 0], 2),
    cylinder(0.044, 0.14, [0, 0.99, 0.57], [-0.58, 0, 0], 16),
    // Key switch / PIN pad boss on right of console
    roundedBox([0.08, 0.045, 0.022], 0.006, [-0.11, 1.005, 0.575], [-0.42, 0, 0], 2),
    // E-stop collar on left of console
    cylinder(0.028, 0.018, [0.115, 1.015, 0.585], [-0.42, 0, 0], 14),
  ]

  // Angled A4 clipboard / document tray just forward of steering console
  const clipboard = [
    roundedBox([0.23, 0.016, 0.30], 0.006, [0.06, 0.935, 0.80], [-0.36, 0, 0], 2),
    box([0.23, 0.024, 0.014], [0.06, 0.885, 0.67], [-0.36, 0, 0]),
  ]

  // Ruggedized Zebra-style WMS terminal body (tilted up & inward toward standing operator)
  const wmsHousing = roundedBox([0.225, 0.158, 0.034], 0.012, [-0.20, 1.205, 0.672], [0.34, -0.22, 0], 2)

  // Side barcode scanner holster + docked cordless scanner on right console pillar
  const scannerHolster = [
    roundedBox([0.068, 0.145, 0.088], 0.012, [-0.362, 0.93, 0.64], [0.14, 0, -0.06], 2),
    // Scanner handle protruding from holster
    roundedBox([0.036, 0.11, 0.045], 0.01, [-0.366, 1.015, 0.655], [0.22, 0, -0.06], 2),
    // Angled barcode scanner head
    roundedBox([0.054, 0.056, 0.098], 0.012, [-0.368, 1.068, 0.688], [0.16, 0, -0.06], 2),
  ]

  return merge([...sideVents, hoodTray, ...consolePod, ...clipboard, wmsHousing, ...scannerHolster])
}

/** Heavy black rubber: wrap-around front bumper, anti-fatigue standing mat, entry treads & recessed central drive wheel. */
function buildRubberParts(): BufferGeometry {
  // Wrap-around heavy front rubber bumper (z = 1.18 front face)
  const bumper = [
    roundedBox([0.81, 0.125, 0.085], 0.035, [0, 0.115, 1.142], undefined, 3),
    ...mirrored((s) => roundedBox([0.052, 0.115, 0.34], 0.02, [s * 0.388, 0.115, 0.99], undefined, 2)),
    ...mirrored((s) => roundedBox([0.085, 0.12, 0.075], 0.022, [s * 0.368, 0.115, 1.132], [0, s * 0.42, 0], 2)),
  ]

  // Anti-fatigue standing platform mat (y = 0.135) with raised traction ribs & presence pad
  const floorMat = [
    roundedBox([0.65, 0.022, 0.53], 0.008, [0, 0.132, 0.225], undefined, 2),
    ...Array.from({ length: 7 }, (_, i) => box([0.56, 0.005, 0.016], [0, 0.145, 0.015 + i * 0.07])),
    // Dead-man presence pedal pad
    roundedBox([0.22, 0.008, 0.20], 0.004, [-0.09, 0.146, 0.23], undefined, 1),
    // Side entry step non-slip rubber strips
    ...mirrored((s) => box([0.036, 0.01, 0.42], [s * 0.37, 0.132, 0.22])),
  ]

  // Front central drive wheel (Ø 230 mm => radius 0.115) tucked under the front skirt
  const driveWheelTire = pin(0.115, 0.096, [0, 0.115, 0.85], 24)

  // Two small recessed stabilizer caster wheels tucked inside the front chassis corners (Ø 120 mm)
  const casters = mirrored((s) => pin(0.06, 0.044, [s * 0.265, 0.06, 0.62], 16))

  return merge([...bumper, ...floorMat, driveWheelTire, ...casters])
}

/** Contoured padded operator backrest (z = -0.10) with thick vertical cushions & side hip bolsters. */
function buildBackrestCushions(): BufferGeometry {
  return merge([
    // Twin vertical lumbar cushions with breathable center channel
    ...mirrored((s) => roundedBox([0.23, 0.48, 0.088], 0.032, [s * 0.135, 0.77, -0.095], undefined, 3)),
    // Upper contoured shoulder/lean bolster
    roundedBox([0.55, 0.135, 0.092], 0.036, [0, 1.03, -0.105], undefined, 3),
    // Lower lumbar base pad
    roundedBox([0.52, 0.11, 0.082], 0.028, [0, 0.50, -0.10], undefined, 2),
    // Sculpted side hip bolsters angling forward to cradle the operator
    ...mirrored((s) => roundedBox([0.095, 0.42, 0.155], 0.032, [s * 0.295, 0.76, -0.045], [0, -s * 0.24, 0], 3)),
  ])
}

/** Tapered steel forks (z = -0.22 to -1.46) with beveled entry tips, lift linkage bars & wheel hubs. */
function buildForksAndSteel(): BufferGeometry {
  // Tapered fork blade profile with beveled entry tip and tandem roller cutout underneath
  const forkBlade = new Shape()
  forkBlade.moveTo(-0.22, 0.095)
  forkBlade.lineTo(-1.37, 0.095)
  // Beveled entry tip
  forkBlade.lineTo(-1.46, 0.056)
  forkBlade.lineTo(-1.46, 0.038)
  forkBlade.lineTo(-1.37, 0.044)
  // Cutout pocket above the tandem load rollers (z = -1.36 to -1.15)
  forkBlade.lineTo(-1.35, 0.072)
  forkBlade.lineTo(-1.15, 0.072)
  forkBlade.lineTo(-1.13, 0.044)
  forkBlade.lineTo(-0.22, 0.044)
  forkBlade.closePath()

  const forks = mirrored((s) => [
    // Main tapered steel fork blade (top at y = 0.095)
    sideProfile(forkBlade, 0.15, 0.006, s * 0.20),
    // Fork heel / vertical carriage weldment
    box([0.148, 0.16, 0.065], [s * 0.20, 0.14, -0.215]),
    // Hydraulic lift linkage pushrod underneath each fork
    box([0.036, 0.022, 0.94], [s * 0.20, 0.034, -0.69]),
    // Tandem roller rocker clevis plates & axle pins
    box([0.012, 0.042, 0.18], [s * 0.20 + 0.046, 0.048, -1.26]),
    box([0.012, 0.042, 0.18], [s * 0.20 - 0.046, 0.048, -1.26]),
    pin(0.013, 0.115, [s * 0.20, 0.0425, -1.32], 10),
    pin(0.013, 0.115, [s * 0.20, 0.0425, -1.20], 10),
  ])

  return merge([
    ...forks,
    // Lift linkage torque tube & central hydraulic lift cylinder behind lower bulkhead
    pin(0.024, 0.56, [0, 0.145, -0.20], 14),
    cylinder(0.036, 0.34, [0, 0.30, -0.18], undefined, 14),
    // Front drive wheel hub & steering yoke
    pin(0.066, 0.102, [0, 0.115, 0.85], 16),
    box([0.125, 0.12, 0.07], [0, 0.21, 0.85]),
    // A4 clipboard spring clip
    box([0.095, 0.016, 0.032], [0.06, 0.992, 0.922], [-0.36, 0, 0]),
  ])
}

/** Tandem polyurethane orange/amber load rollers (Ø 85 mm) tucked under both rear fork tips. */
function buildLoadRollers(): BufferGeometry {
  return merge(
    mirrored((s) => [
      // Tandem Ø 85 mm (r = 0.0425) load rollers at z = -1.32 and z = -1.20
      pin(0.0425, 0.076, [s * 0.20, 0.0425, -1.32], 18),
      pin(0.0425, 0.076, [s * 0.20, 0.0425, -1.20], 18),
      // Small pallet-entry guide roller at the beveled fork tip
      pin(0.02, 0.056, [s * 0.20, 0.036, -1.425], 12),
    ]),
  )
}

/** Emissive white LED daytime running light bar across the front nose. */
function buildFrontDrl(): BufferGeometry {
  return merge([
    // Central horizontal LED light bar
    roundedBox([0.52, 0.024, 0.024], 0.007, [0, 0.525, 1.162], [-0.14, 0, 0], 2),
    // Angled signature corner LED strips
    ...mirrored((s) => box([0.085, 0.022, 0.022], [s * 0.30, 0.505, 1.146], [-0.14, -s * 0.32, -s * 0.22])),
  ])
}

/** Red emergency-stop mushroom button and rear chassis reflectors. */
function buildRedAccents(): BufferGeometry {
  return merge([
    // Emergency stop mushroom button on left side of operator console
    cylinder(0.022, 0.016, [0.115, 1.032, 0.578], [-0.42, 0, 0], 16),
    // Rear safety reflectors on load backrest posts
    ...mirrored((s) => box([0.024, 0.065, 0.008], [s * 0.365, 0.42, -0.224])),
  ])
}

/** jetPILOT-style multifunction butterfly steering wheel (curved double-grip tiller + thumb throttles + central horn pad). */
function buildTillerWheel(): BufferGeometry {
  const grips = mirrored((s) => [
    // Sculpted curved D-grip butterfly handle
    tube(
      [
        [s * 0.055, 0.02, -0.01],
        [s * 0.165, 0.03, -0.025],
        [s * 0.195, 0.058, -0.052],
        [s * 0.17, 0.095, -0.082],
        [s * 0.065, 0.072, -0.058],
      ],
      0.016,
      22,
      0.35,
    ),
    // Thumb-actuated butterfly drive throttle rocker
    roundedBox([0.048, 0.016, 0.036], 0.005, [s * 0.10, 0.066, -0.042], [-0.55, 0, -s * 0.14], 2),
  ])

  return merge([
    // Tilted steering stem angled back toward standing operator
    cylinder(0.022, 0.16, [0, -0.035, 0.028], [-0.58, 0, 0], 14),
    // Sculpted central hub
    roundedBox([0.145, 0.052, 0.095], 0.018, [0, 0.042, -0.025], [-0.58, 0, 0], 2),
    // Raised central horn pad
    roundedBox([0.075, 0.018, 0.048], 0.006, [0, 0.066, -0.04], [-0.58, 0, 0], 2),
    ...grips,
  ])
}

// ── Pre-built merged geometries (12 draw calls total for the truck) ───────────

const bodyPaintGeo = buildPaintBody()
const bodyDarkGeo = buildDarkPaintBody()
const bodyPlasticGeo = buildPlasticDetails()
const bodyRubberGeo = buildRubberParts()
const backrestSeatGeo = buildBackrestCushions()
const forksSteelGeo = buildForksAndSteel()
const loadRollersGeo = buildLoadRollers()
const frontDrlGeo = buildFrontDrl()
const redAccentsGeo = buildRedAccents()
const tillerGeo = buildTillerWheel()

const ALL_SLOTS = cartonPositions(4)

/** Visual 3D model for the Cat. 1A order picker, including its trailing prep pallet that fills up as cartons are picked. */
export function OrderPickerModel({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const tiller = useRef<Group>(null)
  const safetyLights = useRef<Group>(null)
  const pickedCount = useGameStore((s) => (s.pickingOrder ? totalPickedCartons(s.pickingOrder) : 0))
  const wrapped = useGameStore((s) => Boolean(s.pickingOrder?.wrapped))
  const labeled = useGameStore((s) => Boolean(s.pickingOrder?.labeled))
  const cartons = useMemo(() => ALL_SLOTS.slice(0, Math.min(pickedCount, ALL_SLOTS.length)), [pickedCount])
  const wrapHeight = Math.max(CARTON.height, Math.ceil(Math.max(1, pickedCount) / 6) * CARTON.height)

  useFrame(({ clock }) => {
    if (tiller.current) tiller.current.rotation.y = rigRef.current.steerAngle * 1.4
    const { phase, keyOn } = useGameStore.getState()
    const flashing = phase === 'driving' && keyOn
    materials.beacon.emissiveIntensity = flashing && clock.elapsedTime % 1 < 0.15 ? 6 : 0.3
    if (safetyLights.current) safetyLights.current.visible = flashing
  })

  return (
    <>
      <mesh geometry={bodyPaintGeo} material={materials.paint} castShadow receiveShadow />
      <mesh geometry={bodyDarkGeo} material={materials.darkPaint} castShadow receiveShadow />
      <mesh geometry={bodyPlasticGeo} material={materials.plastic} castShadow receiveShadow />
      <mesh geometry={bodyRubberGeo} material={materials.rubber} castShadow receiveShadow />
      <mesh geometry={backrestSeatGeo} material={materials.seat} castShadow receiveShadow />
      <mesh geometry={forksSteelGeo} material={materials.wornSteel} castShadow receiveShadow />
      <mesh geometry={loadRollersGeo} material={polyurethaneMat} castShadow receiveShadow />
      <mesh geometry={frontDrlGeo} material={drlMat} />
      <mesh geometry={redAccentsGeo} material={eStopMat} />

      {/* Amber LED warning strobe beacon on front-left corner mast */}
      <mesh position={[0.31, 1.402, 0.90]} material={materials.beacon}>
        <cylinderGeometry args={[0.042, 0.052, 0.084, 16]} />
      </mesh>

      {/* jetPILOT-style multifunction steering wheel */}
      <group ref={tiller} position={[0, 1.055, 0.545]}>
        <mesh geometry={tillerGeo} material={materials.plastic} castShadow />
      </group>

      {/* Backlit Zebra-style WMS terminal screen facing the operator */}
      <mesh position={[-0.196, 1.211, 0.656]} rotation={[-0.34, Math.PI - 0.22, 0, 'YXZ']} material={wmsScreenMat}>
        <planeGeometry args={[0.188, 0.126]} />
      </mesh>

      {/* Preparation Euro pallet carried on the rear forks */}
      <group position={[0, 0.095, -0.84]}>
        <mesh geometry={palletGeo} material={woodMat} castShadow receiveShadow />
        {cartons.map((at, i) => (
          <mesh key={i} geometry={cartonGeo} material={cartonMat} position={[at[0], at[1], at[2]]} castShadow receiveShadow />
        ))}
        {/* Glossy 3D stretch-wrap film once passed through the Filmeuse */}
        {wrapped && pickedCount > 0 && (
          <mesh position={[0, PALLET.height + wrapHeight / 2, 0]} material={wrapFilmMat}>
            <boxGeometry args={[0.82, wrapHeight + 0.02, 1.22]} />
          </mesh>
        )}
        {/* White GS1/SSCC shipping label once passed through Étiquetage */}
        {labeled && pickedCount > 0 && (
          <mesh position={[0, PALLET.height + Math.min(0.32, wrapHeight * 0.6), -0.615]} material={ssccLabelMat}>
            <planeGeometry args={[0.24, 0.16]} />
          </mesh>
        )}
      </group>

      {/* Floor safety zone (red side lines + front BlueSpot) */}
      <group ref={safetyLights} visible={false} position-y={0.008}>
        {([1, -1] as const).map((side) => (
          <mesh key={side} position={[side * 0.95, 0, -0.15]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.055, 2.7]} />
            <meshBasicMaterial color="#ff2020" transparent opacity={0.68} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, 2.8]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.3, 24]} />
          <meshBasicMaterial color="#1f88ff" transparent opacity={0.6} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        {/* Vivid red spill light illuminating lower racks and ground pallets as you pass */}
        <pointLight position={[0, 0.32, 0.1]} color="#ff1810" intensity={14} distance={6.5} decay={2} />
      </group>
    </>
  )
}

/** Carried carton shown in front of the operator's first-person view when walking on foot. */
export function CarriedCarton({ rigRef }: { rigRef: RefObject<TruckRig> }) {
  const mesh = useRef<Group>(null)

  useFrame(() => {
    const op = rigRef.current.operator
    if (!mesh.current) return
    mesh.current.visible = op.onFoot && op.carryingCarton
    if (!mesh.current.visible) return
    const forwardX = Math.sin(op.yaw)
    const forwardZ = Math.cos(op.yaw)
    mesh.current.position.set(op.position.x + forwardX * 0.58, 1.12, op.position.z + forwardZ * 0.58)
    mesh.current.rotation.y = op.yaw
  })

  return (
    <group ref={mesh} visible={false}>
      <mesh geometry={cartonGeo} material={cartonMat} castShadow />
    </group>
  )
}

export const PICKER_PALLET_Z = -0.84
export const PICKER_PALLET_TOP = 0.095 + PALLET.height
