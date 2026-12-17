import { describe, expect, it } from 'vitest'
import { seededRandom } from '../engine/random'
import {
  activePickingLine,
  advancePickingOrder,
  advanceProcessStage,
  generatePickingOrder,
  isInActiveProcessZone,
  processStageTarget,
  remainingCutoffSeconds,
  totalPickedCartons,
} from './pickingOrders'

describe('WMS picking orders & 3PL process chain (Cat. 1A)', () => {
  it('generates a 3-line picking order with 18-digit SSCC sorted by ascending aisle', () => {
    const order = generatePickingOrder({ random: seededRandom(12), nowMs: 1000 })
    expect(order).not.toBeNull()
    expect(order!.lines).toHaveLength(3)
    expect(order!.sscc).toHaveLength(18)
    expect(order!.stage).toBe('picking')
    for (let i = 1; i < order!.lines.length; i++) {
      expect(order!.lines[i].aisle).toBeGreaterThanOrEqual(order!.lines[i - 1].aisle)
    }
  })

  it('advances through picking -> control -> wrapping -> labeling -> expedition', () => {
    let order = generatePickingOrder({ random: seededRandom(99), lineCount: 2, nowMs: 0 })!
    const expectedTotal = order.lines.reduce((s, l) => s + l.quantity, 0)
    for (let i = 0; i < expectedTotal; i++) {
      expect(activePickingLine(order)).not.toBeNull()
      order = advancePickingOrder(order).order
    }
    expect(order.stage).toBe('control')
    expect(totalPickedCartons(order)).toBe(expectedTotal)

    const s1 = advanceProcessStage(order)
    expect(s1.completed).toBe(false)
    expect(s1.order.stage).toBe('wrapping')

    const s2 = advanceProcessStage(s1.order)
    expect(s2.order.stage).toBe('labeling')
    expect(s2.order.wrapped).toBe(true)

    const s3 = advanceProcessStage(s2.order)
    expect(s3.order.stage).toBe('expedition')
    expect(s3.order.labeled).toBe(true)

    const s4 = advanceProcessStage(s3.order)
    expect(s4.completed).toBe(true)
  })

  it('detects process zone arrival and computes cut-off countdown', () => {
    let order = generatePickingOrder({ random: seededRandom(5), lineCount: 1, nowMs: 10_000 })!
    while (order.stage === 'picking') order = advancePickingOrder(order).order
    const ctrl = processStageTarget('control')
    expect(isInActiveProcessZone(order, ctrl.position[0], ctrl.position[2])).toBe(true)
    expect(isInActiveProcessZone(order, ctrl.position[0] + 40, ctrl.position[2])).toBe(false)
    expect(remainingCutoffSeconds(order, 20_000)).toBe(order.cutoffSeconds - 10)
  })
})
