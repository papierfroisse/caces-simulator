import { useEffect, useState } from 'react'
import type { MissionType } from '../game/wms/missions'
import { activePickingLine, currentOrderTarget, remainingCutoffSeconds, type PickingStage } from '../game/wms/pickingOrders'
import { useGameStore } from '../store/useGameStore'

const FLOWS: readonly { type: MissionType; label: string }[] = [
  { type: 'receiving', label: 'Réception' },
  { type: 'restock', label: 'Réassort' },
  { type: 'shipping', label: 'Expédition' },
]

const PROCESS_STEPS: readonly { stage: Exclude<PickingStage, 'picking'>; label: string }[] = [
  { stage: 'control', label: 'Contrôle' },
  { stage: 'wrapping', label: 'Filmage' },
  { stage: 'labeling', label: 'SSCC' },
  { stage: 'expedition', label: 'Expéd.' },
]

const STAGE_ORDER: readonly PickingStage[] = ['picking', 'control', 'wrapping', 'labeling', 'expedition']

function formatTimer(seconds: number): string {
  const neg = seconds < 0
  const abs = Math.abs(seconds)
  const m = Math.floor(abs / 60)
  const s = abs % 60
  return `${neg ? '-' : ''}${m}:${String(s).padStart(2, '0')}`
}

function PickingTerminal() {
  const order = useGameStore((s) => s.pickingOrder)
  const completed = useGameStore((s) => s.completedPickingOrders)
  const otif = useGameStore((s) => s.otifPickingOrders)
  const nextPickingOrder = useGameStore((s) => s.nextPickingOrder)
  const truckX = useGameStore((s) => s.telemetry.truckX)
  const truckZ = useGameStore((s) => s.telemetry.truckZ)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  if (!order) return null
  const active = activePickingLine(order)
  const target = currentOrderTarget(order)
  const [tx, , tz] = target.position
  const distance = Math.round(Math.hypot(tx - truckX, tz - truckZ))
  const leftSec = remainingCutoffSeconds(order, now)
  const otifPct = completed > 0 ? Math.round((otif / completed) * 100) : 100
  const stageIdx = STAGE_ORDER.indexOf(order.stage)

  return (
    <aside className="wms-terminal" aria-label="Terminal Picking">
      <div className="wms-header">
        <span className="wms-badge">WMS · {order.id}</span>
        <span className="wms-score">
          OTIF {otifPct}% · {completed} cmd
        </span>
      </div>
      <div className="wms-title">
        {active ? `Picking ${order.activeIndex + 1}/${order.lines.length} — ${active.product.name}` : `Process → ${target.label}`}
      </div>
      <div className="wms-product">
        {active ? (
          <>
            <strong>{active.product.sku}</strong> · Qté : {active.picked}/{active.quantity} cartons
            <div className="wms-meta">
              {active.product.sector} · Cut-off : <b style={{ color: leftSec < 60 ? '#ff6b57' : '#f3f5f6' }}>{formatTimer(leftSec)}</b>
            </div>
          </>
        ) : (
          <>
            <strong>SSCC</strong> {order.sscc}
            <div className="wms-meta">
              Cut-off départ : <b style={{ color: leftSec < 60 ? '#ff6b57' : '#2ecc71' }}>{formatTimer(leftSec)}</b>
            </div>
          </>
        )}
      </div>
      <div className="wms-steps">
        {order.lines.map((line, i) => {
          const done = line.picked >= line.quantity
          const current = order.stage === 'picking' && i === order.activeIndex
          return (
            <div
              key={line.id}
              className={`wms-step ${current ? 'wms-step-active wms-step-pickup' : done ? 'wms-step-done' : ''}`}
            >
              <span className="wms-step-tag">
                {done ? '✓' : `${line.picked}/${line.quantity}`} {line.product.sku}
              </span>
              <span className="wms-step-addr">{line.addressLabel}</span>
            </div>
          )
        })}
        <div className="wms-flows" style={{ marginTop: 2 }}>
          {PROCESS_STEPS.map(({ stage, label }) => {
            const idx = STAGE_ORDER.indexOf(stage)
            const done = stageIdx > idx
            const current = order.stage === stage
            return (
              <span
                key={stage}
                className="wms-btn"
                style={{
                  flex: 1,
                  textAlign: 'center',
                  cursor: 'default',
                  background: current ? '#2ecc71' : done ? 'rgb(46 204 113 / 22%)' : 'transparent',
                  color: current ? '#14181c' : done ? '#8ef0b5' : undefined,
                  borderColor: current || done ? '#2ecc71' : undefined,
                  fontWeight: current ? 700 : 400,
                }}
              >
                {done ? '✓ ' : ''}
                {label}
              </span>
            )
          })}
        </div>
      </div>
      <div className="wms-footer">
        <span className="wms-distance">Cible : {distance} m</span>
        <button
          type="button"
          className="wms-btn"
          onClick={(e) => {
            e.currentTarget.blur()
            nextPickingOrder()
          }}
        >
          Nouvel ordre
        </button>
      </div>
    </aside>
  )
}

/** On-board WMS / Zebra-style mission terminal shown in warehouse mode. */
export function WmsTerminal() {
  const place = useGameStore((s) => s.place)
  const vehicleType = useGameStore((s) => s.vehicleType)
  const mission = useGameStore((s) => s.mission)
  const completed = useGameStore((s) => s.completedMissions)
  const nextMission = useGameStore((s) => s.nextMission)
  const truckX = useGameStore((s) => s.telemetry.truckX)
  const truckZ = useGameStore((s) => s.telemetry.truckZ)

  if (place !== 'warehouse') return null
  if (vehicleType === 'cat1a') return <PickingTerminal />
  if (!mission) return null

  const picking = mission.status === 'pickup'
  const [tx, , tz] = picking ? mission.fromPos : mission.toPos
  const distance = Math.round(Math.hypot(tx - truckX, tz - truckZ))

  const chooseFlow = (type?: MissionType) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur()
    nextMission(type)
  }

  return (
    <aside className="wms-terminal" aria-label="Terminal WMS">
      <div className="wms-header">
        <span className="wms-badge">WMS · {mission.id}</span>
        <span className="wms-score">Validées : {completed}</span>
      </div>
      <div className="wms-title">{mission.title}</div>
      <div className="wms-product">
        <strong>{mission.product.sku}</strong> — {mission.product.name}
        <div className="wms-meta">
          {mission.product.sector} · EAN {mission.product.barcode}
        </div>
      </div>
      <div className="wms-steps">
        <div className={`wms-step ${picking ? 'wms-step-active wms-step-pickup' : 'wms-step-done'}`}>
          <span className="wms-step-tag">{picking ? '1. PRENDRE' : '✓ PRIS'}</span>
          <span className="wms-step-addr">{mission.fromLabel}</span>
        </div>
        <div className={`wms-step ${!picking ? 'wms-step-active wms-step-drop' : ''}`}>
          <span className="wms-step-tag">2. DÉPOSER</span>
          <span className="wms-step-addr">{mission.toLabel}</span>
        </div>
      </div>
      <div className="wms-footer">
        <span className="wms-distance">Cible : {distance} m</span>
        <div className="wms-flows">
          {FLOWS.map(({ type, label }) => (
            <button
              key={type}
              type="button"
              className={mission.type === type ? 'wms-btn active' : 'wms-btn'}
              onClick={chooseFlow(type)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}
