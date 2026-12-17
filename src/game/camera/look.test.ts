import { describe, expect, it } from 'vitest'
import { CENTRED, direction, drag, wheel } from './look'

const limits = [-0.3, 1] as const

describe('camera look', () => {
  it('turns right when dragged right, and down when dragged down', () => {
    const look = drag(CENTRED, 100, 50, limits)
    const [x, y] = direction(look.yaw, look.pitch)
    expect(x).toBeLessThan(0) // X is the truck's left
    expect(y).toBeLessThan(0)
  })

  it('stops at the pitch limits but turns all the way round', () => {
    expect(drag(CENTRED, 0, 5000, limits).pitch).toBe(1)
    expect(drag(CENTRED, 0, -5000, limits).pitch).toBe(-0.3)
    expect(drag(CENTRED, -2000, 0, limits).yaw).toBeGreaterThan(2 * Math.PI)
  })

  it('zooms within limits', () => {
    expect(wheel(CENTRED, -100).zoom).toBeLessThan(1)
    expect(wheel(CENTRED, 1e5).zoom).toBe(2)
  })
})
