import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { seededRandom } from './random'

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2D canvas unavailable')
  draw(context)
  const texture = new CanvasTexture(canvas)
  if (srgb) texture.colorSpace = SRGBColorSpace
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
    c.arc(random() * width, random() * height, r, 0, 7)
    c.fill()
  }
}

/** One 4 m slab of polished concrete, with its saw-cut joint. */
export const concreteTexture = () =>
  paint(1024, 1024, (c) => {
    const random = seededRandom(11)
    c.fillStyle = '#8f9190'
    c.fillRect(0, 0, 1024, 1024)
    speckle(c, random, 140, 170, (v) => `rgba(${v > 0.5 ? '255,255,255' : '40,42,44'},0.018)`)
    speckle(c, random, 9000, 1.6, (v) => `rgba(${v > 0.5 ? '225,225,220' : '60,62,64'},0.22)`)
    c.lineWidth = 2
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(30,30,32,${0.04 + random() * 0.07})`
      c.beginPath()
      const x = random() * 1024
      const y = random() * 1024
      c.moveTo(x, y)
      c.quadraticCurveTo(x + random() * 200, y + random() * 200, x + random() * 300 - 100, y + random() * 400)
      c.stroke()
    }
    c.strokeStyle = 'rgba(45,46,48,0.85)'
    c.lineWidth = 5
    c.strokeRect(0, 0, 1024, 1024)
  })

export const woodTexture = () =>
  paint(512, 128, (c) => {
    const random = seededRandom(5)
    c.fillStyle = '#c19a64'
    c.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${random() > 0.5 ? '95,62,28' : '235,205,155'},${0.1 + random() * 0.2})`
      c.lineWidth = 0.6 + random() * 1.8
      const y = random() * 128
      c.beginPath()
      c.moveTo(0, y)
      c.bezierCurveTo(170, y + random() * 10 - 5, 340, y + random() * 10 - 5, 512, y)
      c.stroke()
    }
    speckle(c, random, 5, 7, () => 'rgba(80,48,20,0.55)')
  })

export const cardboardTexture = () =>
  paint(256, 256, (c) => {
    const random = seededRandom(8)
    c.fillStyle = '#b98d5a'
    c.fillRect(0, 0, 256, 256)
    speckle(c, random, 1500, 1.4, (v) => `rgba(${v > 0.5 ? '255,235,200' : '70,45,20'},0.12)`)
    c.fillStyle = 'rgba(222,200,160,0.75)'
    c.fillRect(0, 108, 256, 40)
    c.strokeStyle = 'rgba(70,45,20,0.6)'
    c.lineWidth = 4
    c.strokeRect(0, 0, 256, 256)
    c.fillStyle = '#efece4'
    c.fillRect(160, 172, 70, 48)
    c.fillStyle = '#222'
    for (let x = 166; x < 222; x += 3 + random() * 4) c.fillRect(x, 178, 1.5, 26)
  })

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
