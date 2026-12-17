import { currentOrderTarget } from '../game/wms/pickingOrders'
import { DOCKS, HALL, TRAILER, ZONES } from '../game/world/layout'
import { BAY_PITCH, RACK, RACKS } from '../game/world/rackSpec'
import { useGameStore } from '../store/useGameStore'

const W = 216
const H = 132
const PAD = 6

/** Maps world (x, z) to SVG (sx, sy). North (+Z) is top, Aisle 1 (+X) is left, matching plan-entrepot.png. */
const toSvgX = (x: number) => PAD + ((HALL.width / 2 - x) / HALL.width) * (W - PAD * 2)
const toSvgY = (z: number) => PAD + ((HALL.length / 2 - z) / (HALL.length + TRAILER.length)) * (H - PAD * 2)
const scaleX = (w: number) => (w / HALL.width) * (W - PAD * 2)
const scaleY = (l: number) => (l / (HALL.length + TRAILER.length)) * (H - PAD * 2)

/** Top-down warehouse minimap showing aisles, process zones, docks, truck pose, and active WMS target. */
export function Minimap() {
  const place = useGameStore((s) => s.place)
  const vehicleType = useGameStore((s) => s.vehicleType)
  const mission = useGameStore((s) => s.mission)
  const pickingOrder = useGameStore((s) => s.pickingOrder)
  const truckX = useGameStore((s) => s.telemetry.truckX)
  const truckZ = useGameStore((s) => s.telemetry.truckZ)
  const truckYaw = useGameStore((s) => s.telemetry.truckYaw)

  const tx = toSvgX(truckX)
  const ty = toSvgY(truckZ)
  // In SVG, +Z (north) is up (-Y) and +X is left (-X), so yaw=0 points up, positive yaw turns left (-deg).
  const headingDeg = (-truckYaw * 180) / Math.PI

  let target: { pos: readonly [number, number, number]; color: string } | null = null
  if (place === 'warehouse') {
    if (vehicleType === 'cat1a' && pickingOrder) {
      const t = currentOrderTarget(pickingOrder)
      target = { pos: t.position, color: t.isZone ? '#2ecc71' : '#ff9f1c' }
    } else if (mission && mission.status !== 'done') {
      target = {
        pos: mission.status === 'pickup' ? mission.fromPos : mission.toPos,
        color: mission.status === 'pickup' ? '#ff9f1c' : '#2ecc71',
      }
    }
  }

  return (
    <div className="minimap" aria-label="Plan de l’entrepôt">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {/* Hall floor */}
        <rect
          x={PAD}
          y={PAD}
          width={W - PAD * 2}
          height={scaleY(HALL.length)}
          fill="#22282e"
          stroke="#48525c"
          strokeWidth={1}
          rx={2}
        />
        {/* Process zones (north) */}
        {ZONES.map((z) => (
          <rect
            key={z.title}
            x={toSvgX(z.x + z.width / 2)}
            y={toSvgY(z.z + z.length / 2)}
            width={scaleX(z.width)}
            height={scaleY(z.length)}
            fill={z.color}
            opacity={0.45}
          />
        ))}
        {/* Racks (20 aisles + school rack) */}
        {RACKS.map((r) => {
          const len = r.bays * BAY_PITCH
          const w = r.quarterTurns === 0 ? len : RACK.depth
          const l = r.quarterTurns === 0 ? RACK.depth : len
          return (
            <rect
              key={r.id}
              x={toSvgX(r.position[0] + w / 2)}
              y={toSvgY(r.position[1] + l / 2)}
              width={Math.max(1.4, scaleX(w))}
              height={Math.max(1.4, scaleY(l))}
              fill="#e8762c"
              opacity={0.75}
            />
          )
        })}
        {/* Trailers at open docks (south) */}
        {DOCKS.filter((d) => d.trailer).map((d) => (
          <rect
            key={d.x}
            x={toSvgX(d.x + TRAILER.width / 2)}
            y={toSvgY(-HALL.length / 2)}
            width={Math.max(2.2, scaleX(TRAILER.width))}
            height={scaleY(TRAILER.length)}
            fill="#697580"
          />
        ))}
        {/* Active WMS target */}
        {target && (
          <g transform={`translate(${toSvgX(target.pos[0])}, ${toSvgY(target.pos[2])})`}>
            <circle r={6.5} fill={target.color} opacity={0.28} />
            <circle r={3.2} fill={target.color} stroke="#fff" strokeWidth={1} />
          </g>
        )}
        {/* Truck arrow */}
        <g transform={`translate(${tx}, ${ty}) rotate(${headingDeg})`}>
          <polygon points="0,-6 4,4 0,2 -4,4" fill="#ffffff" stroke="#14181c" strokeWidth={0.8} />
        </g>
      </svg>
    </div>
  )
}
