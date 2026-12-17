import { useGameStore } from '../store/useGameStore'

export function Hud() {
  const speedKmh = useGameStore((s) => s.speedKmh)
  return (
    <div className="hud">
      <div className="hud-speed">
        <strong>{Math.abs(speedKmh).toFixed(1).replace('.', ',')}</strong> km/h
        <span className="hud-direction">{speedKmh <= -0.5 ? 'Marche arrière' : ''}</span>
      </div>
      <div className="hud-keys">ZQSD ou flèches : conduire · Espace : frein · F2 : réglages</div>
    </div>
  )
}
