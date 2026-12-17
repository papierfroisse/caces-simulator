import { useGameStore } from '../store/useGameStore'

const decimal = (value: number, digits: number) => value.toFixed(digits).replace('.', ',')

/** INRS ED 766 § 3.5: travel with the forks about 15 cm above the floor. */
const TRAVEL_HEIGHT_CM = 15
const TRAVEL_HEIGHT_TOLERANCE_CM = 10
const CAMERA_LABELS = { chase: 'poursuite', cab: 'cabine', forks: 'fourches' }

/** Most urgent thing the driver should know right now. */
function useAdvice(): { text: string; tone: 'info' | 'warning' | 'success' } | null {
  const { telemetry: t, keyOn, parkingBrake, seatBelt, lastDrop } = useGameStore()
  const moving = Math.abs(t.speedKmh) > 2
  if (!seatBelt) return { text: 'Boucle ta ceinture (B)', tone: moving ? 'warning' : 'info' }
  if (!keyOn) return { text: 'Mets le contact (K)', tone: 'info' }
  if (parkingBrake) return { text: 'Desserre le frein de parc (P)', tone: 'info' }
  if (t.batteryPercent <= 20) return { text: 'Batterie à 20 % : levée coupée, il faut recharger', tone: 'warning' }
  if (moving && t.forkHeightCm > TRAVEL_HEIGHT_CM + TRAVEL_HEIGHT_TOLERANCE_CM)
    return { text: 'Fourches trop hautes pour rouler : environ 15 cm du sol', tone: 'warning' }
  if (t.loadKg > 0 && moving && t.tiltDeg < 1)
    return { text: 'Incline le mât en arrière pour transporter la charge (T)', tone: 'warning' }
  if (t.loadKg === 0 && t.engagement === 'partial')
    return { text: 'Fourches pas assez engagées : avance jusqu’au talon', tone: 'warning' }
  if (t.loadKg === 0 && t.engagement === 'ready' && lastDrop === null)
    return { text: 'Fourches engagées à fond : lève (R)', tone: 'success' }
  if (lastDrop === 'in-zone') return { text: 'Palette posée dans la zone verte. Recule bien droit', tone: 'success' }
  if (lastDrop === 'elsewhere') return { text: 'Palette posée hors de la zone verte', tone: 'info' }
  return null
}

function Lamp({ on, label, tone }: { on: boolean; label: string; tone: 'red' | 'amber' | 'green' }) {
  return <span className={`lamp ${on ? `lamp-${tone}` : ''}`}>{label}</span>
}

export function Hud() {
  const { telemetry: t, keyOn, parkingBrake, seatBelt, cameraMode } = useGameStore()
  const advice = useAdvice()
  return (
    <>
      {advice && (
        <div className={`advice advice-${advice.tone}`} role="status">
          {advice.text}
        </div>
      )}
      <div className="hud">
        <div className="hud-speed">
          <strong>{decimal(Math.abs(t.speedKmh), 1)}</strong> km/h
          <span className="hud-direction">{t.speedKmh <= -0.5 ? 'Marche arrière' : ''}</span>
        </div>
        <dl className="hud-values">
          <dt>Fourches</dt>
          <dd>{decimal(t.forkHeightCm / 100, 2)} m</dd>
          <dt>Mât</dt>
          <dd>
            {decimal(Math.abs(t.tiltDeg), 1)}° {t.tiltDeg > 0 ? 'arrière' : t.tiltDeg < 0 ? 'avant' : ''}
          </dd>
          <dt>Charge</dt>
          <dd>{t.loadKg > 0 ? `${t.loadKg} kg` : 'aucune'}</dd>
          <dt>Batterie</dt>
          <dd>{t.batteryPercent} %</dd>
        </dl>
        <div className="lamps">
          <Lamp on={keyOn} label="Contact K" tone="green" />
          <Lamp on={parkingBrake} label="Frein de parc P" tone="red" />
          <Lamp on={!seatBelt} label="Ceinture B" tone="amber" />
        </div>
      </div>
      <div className="hud-keys">
        <p>
          <b>Z S Q D</b> conduire · <b>Espace</b> frein · <b>H</b> klaxon
        </p>
        <p>
          <b>R F</b> lever, descendre · <b>T G</b> incliner arrière, avant
        </p>
        <p>
          <b>C</b> vue : {CAMERA_LABELS[cameraMode]} · <b>F2</b> réglages
        </p>
      </div>
    </>
  )
}
