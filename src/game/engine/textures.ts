import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { seededRandom } from './random'

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2D canvas unavailable')
  return { canvas, context }
}

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const { canvas, context } = makeCanvas(width, height)
  draw(context)
  const texture = new CanvasTexture(canvas)
  if (srgb) texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** Converts a grayscale height canvas into a seamless tangent-space normal map (linear space). */
export function heightToNormal(heightCanvas: HTMLCanvasElement, strength = 1): CanvasTexture {
  const { width, height } = heightCanvas
  const srcCtx = heightCanvas.getContext('2d')
  if (!srcCtx) throw new Error('2D canvas unavailable')
  const src = srcCtx.getImageData(0, 0, width, height).data

  const { canvas: outCanvas, context: outCtx } = makeCanvas(width, height)
  const out = outCtx.createImageData(width, height)
  const dst = out.data

  const sample = (x: number, y: number) => {
    const wx = (x + width) % width
    const wy = (y + height) % height
    return src[(wy * width + wx) * 4] / 255
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1)
      const t = sample(x, y - 1)
      const tr = sample(x + 1, y - 1)
      const l = sample(x - 1, y)
      const r = sample(x + 1, y)
      const bl = sample(x - 1, y + 1)
      const b = sample(x, y + 1)
      const br = sample(x + 1, y + 1)

      const dx = tr + 2 * r + br - (tl + 2 * l + bl)
      const dy = bl + 2 * b + br - (tl + 2 * t + tr)

      const nx = -dx * strength
      const ny = dy * strength
      const nz = 1
      const invLen = 1 / Math.hypot(nx, ny, nz)

      const i = (y * width + x) * 4
      dst[i] = Math.round((nx * invLen * 0.5 + 0.5) * 255)
      dst[i + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255)
      dst[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255)
      dst[i + 3] = 255
    }
  }

  outCtx.putImageData(out, 0, 0)
  const texture = new CanvasTexture(outCanvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function speckle(c: CanvasRenderingContext2D, random: () => number, count: number, max: number, color: (v: number) => string) {
  const { width, height } = c.canvas
  for (let i = 0; i < count; i++) {
    c.fillStyle = color(random())
    const r = random() * max
    c.beginPath()
    c.arc(random() * width, random() * height, r, 0, Math.PI * 2)
    c.fill()
  }
}

interface ConcreteScuff {
  x: number
  y: number
  cx: number
  cy: number
  ex: number
  ey: number
  width: number
  alpha: number
}

interface ConcreteSwirl {
  x: number
  y: number
  r: number
  start: number
  end: number
  light: boolean
}

function concreteLayout() {
  const random = seededRandom(11)
  const swirls: ConcreteSwirl[] = []
  for (let i = 0; i < 42; i++) {
    const start = random() * Math.PI * 2
    swirls.push({
      x: random() * 1024,
      y: random() * 1024,
      r: 70 + random() * 190,
      start,
      end: start + 0.9 + random() * 2.1,
      light: random() > 0.48,
    })
  }
  const scuffs: ConcreteScuff[] = []
  for (let i = 0; i < 28; i++) {
    const x = 40 + random() * 944
    const y = 40 + random() * 944
    const dx = (random() - 0.5) * 340
    const dy = (random() - 0.5) * 340
    scuffs.push({
      x,
      y,
      cx: x + dx * 0.5 + (random() - 0.5) * 110,
      cy: y + dy * 0.5 + (random() - 0.5) * 110,
      ex: x + dx,
      ey: y + dy,
      width: 4 + random() * 9,
      alpha: 0.045 + random() * 0.085,
    })
  }
  return { swirls, scuffs }
}

/** One 4 m slab of power-troweled light-grey warehouse concrete, with saw-cut joints and tyre scuffs. */
export const concreteTexture = () =>
  paint(1024, 1024, (c) => {
    const random = seededRandom(17)
    const { swirls, scuffs } = concreteLayout()

    // Base power-troweled concrete slab
    c.fillStyle = '#949795'
    c.fillRect(0, 0, 1024, 1024)

    // Large-scale subtle cement mottling
    speckle(c, random, 180, 185, (v) => `rgba(${v > 0.5 ? '240,242,238' : '54,57,60'},0.022)`)

    // Subtle power-trowel circular swirls
    c.lineCap = 'round'
    for (const s of swirls) {
      c.strokeStyle = s.light ? 'rgba(220,223,218,0.045)' : 'rgba(62,65,68,0.04)'
      c.lineWidth = 10 + random() * 16
      c.beginPath()
      c.arc(s.x, s.y, s.r, s.start, s.end)
      c.stroke()
    }

    // Fine sand and mineral aggregate
    speckle(c, random, 11000, 1.5, (v) => `rgba(${v > 0.52 ? '228,228,222' : '52,54,56'},0.2)`)
    speckle(c, random, 2200, 2.2, (v) => `rgba(${v > 0.5 ? '195,196,190' : '74,76,78'},0.14)`)

    // Subtle dust/grime shading near saw-cut joints
    c.strokeStyle = 'rgba(54,56,58,0.16)'
    c.lineWidth = 28
    c.strokeRect(0, 0, 1024, 1024)

    // Forklift cushion-tyre rubber scuffs (feathered dual pass)
    for (const s of scuffs) {
      c.lineCap = 'round'
      c.strokeStyle = `rgba(28,29,31,${s.alpha * 0.55})`
      c.lineWidth = s.width * 1.6
      c.beginPath()
      c.moveTo(s.x, s.y)
      c.quadraticCurveTo(s.cx, s.cy, s.ex, s.ey)
      c.stroke()

      c.strokeStyle = `rgba(22,23,25,${s.alpha})`
      c.lineWidth = s.width * 0.65
      c.beginPath()
      c.moveTo(s.x, s.y)
      c.quadraticCurveTo(s.cx, s.cy, s.ex, s.ey)
      c.stroke()
    }

    // Subtle spalled concrete lip alongside saw-cut expansion joint
    c.strokeStyle = 'rgba(182,184,180,0.32)'
    c.lineWidth = 2
    c.strokeRect(6, 6, 1012, 1012)

    // Dark saw-cut expansion joint along the 4 m slab perimeter
    c.strokeStyle = 'rgba(34,36,38,0.92)'
    c.lineWidth = 6
    c.strokeRect(0, 0, 1024, 1024)
  })

/** Tangent-space normal map matching the 4 m polished concrete slab joints and surface pitting. */
export const concreteNormalTexture = () => {
  const { canvas, context: c } = makeCanvas(1024, 1024)
  const random = seededRandom(23)
  const { swirls } = concreteLayout()

  c.fillStyle = '#808080'
  c.fillRect(0, 0, 1024, 1024)

  // Very subtle trowel swirl relief
  c.lineCap = 'round'
  for (const s of swirls) {
    c.strokeStyle = s.light ? 'rgba(142,142,142,0.18)' : 'rgba(114,114,114,0.18)'
    c.lineWidth = 12
    c.beginPath()
    c.arc(s.x, s.y, s.r, s.start, s.end)
    c.stroke()
  }

  // Fine aggregate micro-grain and concrete pitting
  speckle(c, random, 7500, 1.4, (v) => (v > 0.35 ? 'rgba(150,150,150,0.22)' : 'rgba(82,82,82,0.35)'))
  speckle(c, random, 650, 2.3, () => 'rgba(42,42,42,0.45)')

  // Occasional subtle shrinkage hairline micro-cracks
  c.strokeStyle = 'rgba(56,56,56,0.45)'
  c.lineWidth = 1
  for (let i = 0; i < 4; i++) {
    let x = 120 + random() * 780
    let y = 120 + random() * 780
    c.beginPath()
    c.moveTo(x, y)
    for (let s = 0; s < 6; s++) {
      x += (random() - 0.5) * 44
      y += (random() - 0.5) * 44
      c.lineTo(x, y)
    }
    c.stroke()
  }

  // Beveled shoulder and recessed saw-cut expansion joint
  c.strokeStyle = '#585858'
  c.lineWidth = 14
  c.strokeRect(0, 0, 1024, 1024)
  c.strokeStyle = '#181818'
  c.lineWidth = 6
  c.strokeRect(0, 0, 1024, 1024)

  return heightToNormal(canvas, 1.35)
}

/** Roughness map for the 4 m slab: glossier polished centers, rougher tyre scuffs and joints. */
export const concreteRoughnessTexture = () =>
  paint(
    1024,
    1024,
    (c) => {
      const random = seededRandom(29)
      const { swirls, scuffs } = concreteLayout()

      // Glossier polished center, slightly more matte toward slab edges
      const grad = c.createRadialGradient(512, 512, 90, 512, 512, 720)
      grad.addColorStop(0, '#585858')
      grad.addColorStop(0.65, '#6c6c6c')
      grad.addColorStop(1, '#8a8a8a')
      c.fillStyle = grad
      c.fillRect(0, 0, 1024, 1024)

      // Broad polished/matte wear patches
      speckle(c, random, 120, 160, (v) => `rgba(${v > 0.5 ? '175,175,175' : '58,58,58'},0.065)`)

      // Trowel swirl gloss variation
      c.lineCap = 'round'
      for (const s of swirls) {
        c.strokeStyle = s.light ? 'rgba(65,65,65,0.09)' : 'rgba(165,165,165,0.08)'
        c.lineWidth = 14
        c.beginPath()
        c.arc(s.x, s.y, s.r, s.start, s.end)
        c.stroke()
      }

      // Micro-pitting dust speckles
      speckle(c, random, 4500, 1.6, () => 'rgba(200,200,200,0.16)')

      // Matte rubber tyre scuffs (higher roughness = lighter)
      for (const s of scuffs) {
        c.lineCap = 'round'
        c.strokeStyle = `rgba(218,218,218,${Math.min(0.65, s.alpha * 4.5)})`
        c.lineWidth = s.width * 1.4
        c.beginPath()
        c.moveTo(s.x, s.y)
        c.quadraticCurveTo(s.cx, s.cy, s.ex, s.ey)
        c.stroke()
      }

      // Dusty rough concrete around and inside saw-cut joints
      c.strokeStyle = 'rgba(215,215,215,0.55)'
      c.lineWidth = 26
      c.strokeRect(0, 0, 1024, 1024)
      c.strokeStyle = '#e8e8e8'
      c.lineWidth = 8
      c.strokeRect(0, 0, 1024, 1024)
    },
    false,
  )

interface WoodKnot {
  x: number
  y: number
  rx: number
  ry: number
  angle: number
}

interface WoodGrainLine {
  y: number
  c1y: number
  c2y: number
  width: number
  dark: boolean
  alpha: number
}

const WOOD_KNOTS: WoodKnot[] = [
  { x: 118, y: 54, rx: 16, ry: 7.5, angle: 0.08 },
  { x: 382, y: 84, rx: 12, ry: 5.5, angle: -0.06 },
  { x: 214, y: 186, rx: 18, ry: 8, angle: 0.05 },
  { x: 438, y: 214, rx: 11, ry: 5, angle: -0.09 },
]

const WOOD_NAILS: [number, number][] = [
  [24, 34],
  [24, 94],
  [256, 34],
  [256, 94],
  [488, 34],
  [488, 94],
  [24, 162],
  [24, 222],
  [256, 162],
  [256, 222],
  [488, 162],
  [488, 222],
]

function woodGrainLines(): WoodGrainLine[] {
  const random = seededRandom(5)
  const lines: WoodGrainLine[] = []
  for (let i = 0; i < 210; i++) {
    const y = random() * 256
    lines.push({
      y,
      c1y: y + (random() - 0.5) * 14,
      c2y: y + (random() - 0.5) * 14,
      width: 0.6 + random() * 2.1,
      dark: random() > 0.42,
      alpha: 0.09 + random() * 0.2,
    })
  }
  return lines
}

/** Aged Euro-pallet pine boards with longitudinal grain, knots, and subtle weathering. */
export const woodTexture = () =>
  paint(512, 256, (c) => {
    const random = seededRandom(31)
    const lines = woodGrainLines()

    // Two slightly varied pine planks
    c.fillStyle = '#bf955d'
    c.fillRect(0, 0, 512, 128)
    c.fillStyle = '#b48952'
    c.fillRect(0, 128, 512, 128)

    // Subtle aged grey-brown weathering streaks
    for (let i = 0; i < 18; i++) {
      const y = random() * 256
      c.fillStyle = `rgba(${random() > 0.5 ? '138,126,108' : '92,68,42'},${0.06 + random() * 0.08})`
      c.fillRect(0, y, 512, 4 + random() * 14)
    }

    // Longitudinal pine wood grain (seamless horizontal wrap)
    for (const g of lines) {
      c.strokeStyle = g.dark ? `rgba(84,52,22,${g.alpha})` : `rgba(238,208,158,${g.alpha * 0.9})`
      c.lineWidth = g.width
      c.beginPath()
      c.moveTo(0, g.y)
      c.bezierCurveTo(170, g.c1y, 340, g.c2y, 512, g.y)
      c.stroke()
    }

    // Subtle rough-sawn chatter marks
    for (let x = 0; x < 512; x += 6) {
      c.fillStyle = `rgba(62,40,18,${0.018 + random() * 0.024})`
      c.fillRect(x, 0, 1.5, 256)
    }

    // Fine wood pores
    speckle(c, random, 1400, 1.1, (v) => `rgba(${v > 0.5 ? '240,214,168' : '74,46,20'},0.12)`)

    // Pine knots with concentric rings
    for (const k of WOOD_KNOTS) {
      c.save()
      c.translate(k.x, k.y)
      c.rotate(k.angle)
      c.fillStyle = 'rgba(112,72,34,0.48)'
      c.beginPath()
      c.ellipse(0, 0, k.rx * 1.35, k.ry * 1.35, 0, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = 'rgba(78,46,18,0.72)'
      c.beginPath()
      c.ellipse(0, 0, k.rx * 0.85, k.ry * 0.85, 0, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = 'rgba(46,26,10,0.85)'
      c.beginPath()
      c.ellipse(0, 0, k.rx * 0.4, k.ry * 0.4, 0, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }

    // Plank seam
    c.fillStyle = 'rgba(46,28,12,0.55)'
    c.fillRect(0, 127, 512, 2.5)

    // Countersunk galvanized pallet nail heads
    for (const [nx, ny] of WOOD_NAILS) {
      c.fillStyle = 'rgba(48,32,18,0.55)'
      c.beginPath()
      c.arc(nx, ny, 4.4, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#6d7073'
      c.beginPath()
      c.arc(nx, ny, 2.5, 0, Math.PI * 2)
      c.fill()
    }
  })

/** Tangent-space normal map for aged pine pallets: grain grooves, knot relief, and nail dimples. */
export const woodNormalTexture = () => {
  const { canvas, context: c } = makeCanvas(512, 256)
  const random = seededRandom(37)
  const lines = woodGrainLines()

  c.fillStyle = '#808080'
  c.fillRect(0, 0, 512, 256)

  // Wood grain grooves and ridges
  for (const g of lines) {
    c.strokeStyle = g.dark ? `rgba(88,88,88,${g.alpha * 1.4})` : `rgba(164,164,164,${g.alpha * 1.1})`
    c.lineWidth = g.width
    c.beginPath()
    c.moveTo(0, g.y)
    c.bezierCurveTo(170, g.c1y, 340, g.c2y, 512, g.y)
    c.stroke()
  }

  // Subtle vertical saw-chatter texture
  for (let x = 0; x < 512; x += 6) {
    c.fillStyle = `rgba(110,110,110,${0.08 + random() * 0.08})`
    c.fillRect(x, 0, 1.5, 256)
  }

  // Knot depressions
  for (const k of WOOD_KNOTS) {
    c.save()
    c.translate(k.x, k.y)
    c.rotate(k.angle)
    c.fillStyle = 'rgba(72,72,72,0.55)'
    c.beginPath()
    c.ellipse(0, 0, k.rx * 1.1, k.ry * 1.1, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = 'rgba(118,118,118,0.6)'
    c.beginPath()
    c.ellipse(0, 0, k.rx * 0.55, k.ry * 0.55, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }

  // Plank seam groove
  c.fillStyle = '#282828'
  c.fillRect(0, 126.5, 512, 3)

  // Countersunk nail dimples
  for (const [nx, ny] of WOOD_NAILS) {
    c.fillStyle = '#303030'
    c.beginPath()
    c.arc(nx, ny, 4.8, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#6c6c6c'
    c.beginPath()
    c.arc(nx, ny, 2.4, 0, Math.PI * 2)
    c.fill()
  }

  return heightToNormal(canvas, 1.3)
}

const TAPE_Y = 222
const TAPE_H = 68
const LABEL = { x: 292, y: 324, w: 188, h: 152 }

function drawHandlingPictograms(c: CanvasRenderingContext2D, x: number, y: number) {
  c.save()
  c.strokeStyle = 'rgba(38,26,16,0.78)'
  c.fillStyle = 'rgba(38,26,16,0.78)'
  c.lineWidth = 2.6
  c.lineCap = 'round'
  c.lineJoin = 'round'

  // 1. This Way Up (double arrows + base bar)
  const drawArrow = (ax: number) => {
    c.beginPath()
    c.moveTo(ax, y + 40)
    c.lineTo(ax, y + 10)
    c.stroke()
    c.beginPath()
    c.moveTo(ax, y + 6)
    c.lineTo(ax - 7, y + 18)
    c.lineTo(ax + 7, y + 18)
    c.closePath()
    c.fill()
  }
  drawArrow(x + 12)
  drawArrow(x + 32)
  c.fillRect(x + 2, y + 46, 40, 4)

  // 2. Fragile (wine glass)
  const gx = x + 74
  c.beginPath()
  c.moveTo(gx - 12, y + 8)
  c.lineTo(gx + 12, y + 8)
  c.quadraticCurveTo(gx + 13, y + 29, gx, y + 31)
  c.quadraticCurveTo(gx - 13, y + 29, gx - 12, y + 8)
  c.stroke()
  // Crack line
  c.lineWidth = 1.8
  c.beginPath()
  c.moveTo(gx + 2, y + 9)
  c.lineTo(gx - 2, y + 17)
  c.lineTo(gx + 3, y + 22)
  c.stroke()
  // Stem & base
  c.lineWidth = 2.6
  c.beginPath()
  c.moveTo(gx, y + 31)
  c.lineTo(gx, y + 48)
  c.moveTo(gx - 10, y + 48)
  c.lineTo(gx + 10, y + 48)
  c.stroke()

  // 3. Keep Dry (umbrella)
  const ux = x + 126
  c.beginPath()
  c.arc(ux, y + 26, 17, Math.PI, 0)
  c.closePath()
  c.fill()
  c.beginPath()
  c.moveTo(ux, y + 26)
  c.lineTo(ux, y + 44)
  c.arc(ux - 4, y + 44, 4, 0, Math.PI)
  c.stroke()
  // Raindrops
  for (const [dx, dy] of [
    [-11, 5],
    [0, 3],
    [11, 5],
  ]) {
    c.beginPath()
    c.arc(ux + dx, y + dy, 1.8, 0, Math.PI * 2)
    c.fill()
  }

  c.restore()
}

/** Industrial corrugated kraft shipping carton with packing tape, GS1/SSCC label, and handling marks. */
export const cardboardTexture = () =>
  paint(512, 512, (c) => {
    const random = seededRandom(8)

    // Warm corrugated kraft base with subtle tonal gradient
    const bg = c.createLinearGradient(0, 0, 512, 512)
    bg.addColorStop(0, '#c0935e')
    bg.addColorStop(0.5, '#b68854')
    bg.addColorStop(1, '#ac7f4c')
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 512)

    // Subtle horizontal corrugated flute shading
    for (let y = 0; y < 512; y += 6) {
      c.fillStyle = 'rgba(84,54,24,0.045)'
      c.fillRect(0, y, 512, 2.5)
      c.fillStyle = 'rgba(246,220,180,0.04)'
      c.fillRect(0, y + 3, 512, 2)
    }

    // Recycled kraft paper speckles and fine organic fibers
    speckle(c, random, 4200, 1.5, (v) => `rgba(${v > 0.5 ? '248,224,186' : '66,40,18'},0.13)`)
    c.lineWidth = 0.8
    for (let i = 0; i < 240; i++) {
      const fx = random() * 512
      const fy = random() * 512
      const ang = random() * Math.PI * 2
      const len = 3 + random() * 7
      c.strokeStyle = random() > 0.5 ? 'rgba(82,52,24,0.16)' : 'rgba(235,205,165,0.14)'
      c.beginPath()
      c.moveTo(fx, fy)
      c.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len)
      c.stroke()
    }

    // Subtle box flap center seam (visible through translucent tape)
    c.fillStyle = 'rgba(54,32,14,0.45)'
    c.fillRect(0, 255, 512, 2.5)

    // Perimeter edge crease shading
    c.strokeStyle = 'rgba(64,38,16,0.52)'
    c.lineWidth = 6
    c.strokeRect(0, 0, 512, 512)
    c.strokeStyle = 'rgba(240,214,174,0.22)'
    c.lineWidth = 2
    c.strokeRect(5, 5, 502, 502)

    // Translucent glossy brown/tan packing tape across the middle
    const tapeGrad = c.createLinearGradient(0, TAPE_Y, 0, TAPE_Y + TAPE_H)
    tapeGrad.addColorStop(0, 'rgba(198,154,100,0.58)')
    tapeGrad.addColorStop(0.28, 'rgba(226,188,136,0.64)')
    tapeGrad.addColorStop(0.55, 'rgba(192,146,92,0.56)')
    tapeGrad.addColorStop(1, 'rgba(176,130,78,0.6)')
    c.fillStyle = tapeGrad
    c.fillRect(0, TAPE_Y, 512, TAPE_H)

    // Crisp tape edges and subtle adhesive sheen streaks
    c.fillStyle = 'rgba(250,232,202,0.44)'
    c.fillRect(0, TAPE_Y, 512, 1.8)
    c.fillStyle = 'rgba(72,46,20,0.34)'
    c.fillRect(0, TAPE_Y + TAPE_H - 1.5, 512, 1.8)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = 'rgba(255,244,224,0.08)'
      c.fillRect(0, TAPE_Y + 6 + random() * (TAPE_H - 12), 512, 1.5 + random() * 2)
    }

    // Handling pictograms (bottom-left)
    drawHandlingPictograms(c, 36, 412)

    // Crisp white GS1/SSCC shipping label (bottom-right)
    c.fillStyle = 'rgba(42,26,12,0.2)'
    c.fillRect(LABEL.x + 3, LABEL.y + 3, LABEL.w, LABEL.h)
    c.fillStyle = '#f3f1eb'
    c.fillRect(LABEL.x, LABEL.y, LABEL.w, LABEL.h)
    c.strokeStyle = '#242424'
    c.lineWidth = 1.5
    c.strokeRect(LABEL.x + 6, LABEL.y + 6, LABEL.w - 12, LABEL.h - 12)

    // Label header & logistics metadata (no real brand names)
    c.fillStyle = '#181818'
    c.fillRect(LABEL.x + 6, LABEL.y + 6, LABEL.w - 12, 24)
    c.fillStyle = '#f3f1eb'
    c.font = 'bold 12px Arial'
    c.textAlign = 'left'
    c.fillText('SSCC-18  •  EXPÉDITION', LABEL.x + 12, LABEL.y + 22)

    c.fillStyle = '#1d1d1d'
    c.font = 'bold 11px Arial'
    c.fillText('LOT 24-B8', LABEL.x + 12, LABEL.y + 46)
    c.textAlign = 'right'
    c.fillText('18.5 KG', LABEL.x + LABEL.w - 12, LABEL.y + 46)

    c.font = '10px Arial'
    c.textAlign = 'left'
    c.fillText('ZONE B   •   ALVÉOLE 04', LABEL.x + 12, LABEL.y + 62)

    // Horizontal divider
    c.strokeStyle = '#333333'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(LABEL.x + 6, LABEL.y + 70)
    c.lineTo(LABEL.x + LABEL.w - 6, LABEL.y + 70)
    c.stroke()

    // Realistic GS1-128 style barcode bars
    c.fillStyle = '#141414'
    const barTop = LABEL.y + 78
    const barHeight = 50
    let bx = LABEL.x + 16
    const barEnd = LABEL.x + LABEL.w - 16
    // Start guard bars
    c.fillRect(bx, barTop, 2.5, barHeight + 4)
    c.fillRect(bx + 4.5, barTop, 1.5, barHeight + 4)
    bx += 9
    while (bx < barEnd - 10) {
      const w = random() > 0.72 ? 3.2 : random() > 0.4 ? 2 : 1.2
      const gap = random() > 0.65 ? 3 : 1.6
      if (bx + w < barEnd - 10) c.fillRect(bx, barTop, w, barHeight)
      bx += w + gap
    }
    // Stop guard bars
    c.fillRect(barEnd - 7, barTop, 1.5, barHeight + 4)
    c.fillRect(barEnd - 3.5, barTop, 2.5, barHeight + 4)

    // Human-readable SSCC number
    c.font = 'bold 9.5px monospace'
    c.textAlign = 'center'
    c.fillText('(00) 3 700421 004829103 4', LABEL.x + LABEL.w / 2, LABEL.y + 141)
  })

/** Tangent-space normal map for cardboard cartons: corrugation flutes, flap seams, tape, and label edges. */
export const cardboardNormalTexture = () => {
  const { canvas, context: c } = makeCanvas(512, 512)
  const random = seededRandom(41)

  c.fillStyle = '#808080'
  c.fillRect(0, 0, 512, 512)

  // Subtle corrugated linerboard flutes
  for (let y = 0; y < 512; y++) {
    const wave = Math.sin((y / 6) * Math.PI * 2)
    const v = Math.round(128 + wave * 6)
    c.fillStyle = `rgb(${v},${v},${v})`
    c.fillRect(0, y, 512, 1)
  }

  // Fine paper fiber micro-bump
  speckle(c, random, 3200, 1.2, (v) => (v > 0.5 ? 'rgba(146,146,146,0.22)' : 'rgba(110,110,110,0.22)'))

  // Perimeter corrugated edge seams
  c.strokeStyle = '#363636'
  c.lineWidth = 6
  c.strokeRect(0, 0, 512, 512)

  // Center box flap seam
  c.fillStyle = '#404040'
  c.fillRect(0, 254.5, 512, 3)

  // Raised smooth packing tape strip (softly bridges the seam underneath)
  c.fillStyle = 'rgba(150,150,150,0.85)'
  c.fillRect(0, TAPE_Y, 512, TAPE_H)
  c.fillStyle = '#707070'
  c.fillRect(0, 255.2, 512, 1.6)
  // Subtle tape edge bevel
  c.fillStyle = '#a8a8a8'
  c.fillRect(0, TAPE_Y, 512, 1.5)
  c.fillRect(0, TAPE_Y + TAPE_H - 1.5, 512, 1.5)

  // Slightly raised smooth shipping label
  c.fillStyle = '#8c8c8c'
  c.fillRect(LABEL.x, LABEL.y, LABEL.w, LABEL.h)

  return heightToNormal(canvas, 1.35)
}

/** Roughness map for cardboard cartons: matte kraft body, semi-matte label, glossy packing tape. */
export const cardboardRoughnessTexture = () =>
  paint(
    512,
    512,
    (c) => {
      const random = seededRandom(43)

      // Matte kraft paper body (~0.92 roughness)
      c.fillStyle = '#eaeaea'
      c.fillRect(0, 0, 512, 512)

      // Subtle paper and flute roughness variation
      for (let y = 0; y < 512; y += 6) {
        c.fillStyle = 'rgba(218,218,218,0.28)'
        c.fillRect(0, y, 512, 2.5)
      }
      speckle(c, random, 2400, 1.5, (v) => (v > 0.5 ? 'rgba(248,248,248,0.25)' : 'rgba(210,210,210,0.2)'))

      // Very matte creased edges
      c.strokeStyle = '#f6f6f6'
      c.lineWidth = 6
      c.strokeRect(0, 0, 512, 512)

      // Glossy packing tape strip across the middle (low roughness ~0.20)
      c.fillStyle = '#343434'
      c.fillRect(0, TAPE_Y, 512, TAPE_H)
      for (let i = 0; i < 10; i++) {
        c.fillStyle = 'rgba(82,82,82,0.24)'
        c.fillRect(0, TAPE_Y + 4 + random() * (TAPE_H - 8), 512, 1.5 + random() * 2.5)
      }

      // Semi-matte thermal paper shipping label (~0.74 roughness)
      c.fillStyle = '#bdbdbd'
      c.fillRect(LABEL.x, LABEL.y, LABEL.w, LABEL.h)
    },
    false,
  )

/** One pitch of leaf chain, tiled along its length. */
export const chainTexture = () =>
  paint(64, 64, (c) => {
    c.fillStyle = '#17181a'
    c.fillRect(0, 0, 64, 64)
    for (const x of [4, 20, 36, 52]) {
      c.fillStyle = '#74777b'
      c.fillRect(x, 3, 9, 58)
    }
    c.fillStyle = '#b5b8bb'
    c.fillRect(0, 27, 64, 9)
  })

export const capacityPlateTexture = () =>
  paint(512, 340, (c) => {
    c.fillStyle = '#e9ebec'
    c.fillRect(0, 0, 512, 340)
    c.strokeStyle = '#1b1d1f'
    c.lineWidth = 8
    c.strokeRect(8, 8, 496, 324)
    c.fillStyle = '#1b1d1f'
    c.font = 'bold 34px Arial'
    c.fillText('PLAQUE DE CHARGE', 28, 56)
    c.font = '24px Arial'
    c.fillText('Centre de gravité (mm)', 28, 98)
    // Mast table of a comparable 2.5 t truck: 3390 mm mast, no side-shift.
    const rows = [
      ['Levée', '500', '600', '700'],
      ['3390 mm', '2500 kg', '2270 kg', '2090 kg'],
    ]
    rows.forEach((row, r) =>
      row.forEach((cell, i) => {
        c.strokeRect(28 + i * 114, 120 + r * 70, 114, 70)
        c.font = r === 0 ? 'bold 26px Arial' : '23px Arial'
        c.fillText(cell, 36 + i * 114, 164 + r * 70)
      }),
    )
    c.font = '22px Arial'
    c.fillText('Masse à vide 4280 kg     Batterie 80 V', 28, 306)
  })

export const ratingDecalTexture = () =>
  paint(256, 128, (c) => {
    c.clearRect(0, 0, 256, 128)
    c.fillStyle = '#f4f4f2'
    c.font = 'bold 100px Arial'
    c.textAlign = 'center'
    c.fillText('25', 128, 100)
  })

/** Hanging warehouse sign: one large word and a smaller line. */
export const signTexture = (title: string, subtitle: string, color: string) =>
  paint(512, 160, (c) => {
    c.scale(0.5, 0.5)
    c.fillStyle = color
    c.fillRect(0, 0, 1024, 320)
    c.strokeStyle = '#ffffff'
    c.lineWidth = 10
    c.strokeRect(16, 16, 992, 288)
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.font = 'bold 128px Arial'
    c.fillText(title, 512, 170, 940)
    c.font = '58px Arial'
    c.fillText(subtitle, 512, 256, 940)
  })

/** Rack post, one 10 cm pitch: two slots on blue paint. */
export const postTexture = () =>
  paint(64, 64, (c) => {
    c.fillStyle = '#1f4f8f'
    c.fillRect(0, 0, 64, 64)
    c.fillStyle = '#0c1522'
    c.fillRect(13, 18, 7, 26)
    c.fillRect(44, 18, 7, 26)
  })
