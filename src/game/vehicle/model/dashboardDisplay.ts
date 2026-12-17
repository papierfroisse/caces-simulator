import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three'
import type { Telemetry } from '../../../store/useGameStore'

/** Screen of the truck: battery gauge, speed, fork height, tilt, steering and warning lights. */
export function createDashboardDisplay() {
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 270
  const c = canvas.getContext('2d')
  if (!c) throw new Error('2D canvas unavailable')
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace

  const draw = (t: Telemetry, on: boolean, parkingBrake: boolean, seatBelt: boolean) => {
    c.fillStyle = on ? '#0d1a22' : '#050607'
    c.fillRect(0, 0, 480, 270)
    if (on) {
      const low = t.batteryPercent <= 20
      c.strokeStyle = '#dfe7ea'
      c.lineWidth = 4
      c.strokeRect(20, 20, 150, 46)
      c.fillStyle = low ? '#ff4b3a' : '#57d77c'
      for (let i = 0; i < 10; i++) if (t.batteryPercent > i * 10) c.fillRect(27 + i * 13.8, 27, 11, 32)
      c.fillStyle = '#dfe7ea'
      c.font = 'bold 34px Arial'
      c.textAlign = 'left'
      c.fillText(`${t.batteryPercent} %`, 184, 55)
      c.font = 'bold 96px Arial'
      c.fillText(Math.abs(t.speedKmh).toFixed(0), 24, 172)
      c.font = '26px Arial'
      c.fillText('km/h', 140, 170)
      c.fillText(`Fourches ${(t.forkHeightCm / 100).toFixed(2)} m`, 230, 120)
      c.fillText(`Mât ${t.tiltDeg.toFixed(1)}°`, 230, 156)
      c.fillText(`Charge ${t.loadKg} kg`, 230, 192)
      // Wheel direction indicator
      c.save()
      c.translate(430, 48)
      c.rotate((-t.steerDeg * Math.PI) / 180)
      c.beginPath()
      c.moveTo(0, -24)
      c.lineTo(15, 18)
      c.lineTo(-15, 18)
      c.fill()
      c.restore()
      c.font = 'bold 24px Arial'
      c.fillStyle = parkingBrake ? '#ff4b3a' : '#26343c'
      c.fillText('(P)', 24, 240)
      c.fillStyle = seatBelt ? '#26343c' : '#ffb020'
      c.fillText('CEINTURE', 90, 240)
      c.fillStyle = low ? '#ff4b3a' : '#26343c'
      c.fillText('LEVÉE COUPÉE', 250, 240)
    }
    texture.needsUpdate = true
  }
  return { material: new MeshBasicMaterial({ map: texture, toneMapped: false }), draw }
}
