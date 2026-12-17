import { useEffect } from 'react'
import { useGameStore, type Notice } from '../store/useGameStore'
import { Minimap } from './Minimap'
import { WmsTerminal } from './WmsTerminal'

const decimal = (value: number, digits: number) => value.toFixed(digits).replace('.', ',')

/** INRS ED 766 § 3.5: travel with the forks about 15 cm above the floor. */
const TRAVEL_HEIGHT_CM = 15
const TRAVEL_HEIGHT_TOLERANCE_CM = 10
const CAMERA_LABELS = { chase: 'poursuite', cab: 'cabine', forks: 'fourches', top: 'dessus' }

type Advice = { text: string; tone: 'info' | 'warning' | 'success' }

const NOTICES: Record<Notice, Advice> = {
  'in-zone': { text: 'Palette posée dans la zone verte. Recule bien droit', tone: 'success' },
  target: { text: 'Palette rangée au bon emplacement du palettier. Recule bien droit', tone: 'success' },
  stored: { text: 'Palette rangée dans le palettier. Recule bien droit', tone: 'success' },
  elsewhere: { text: 'Palette posée hors des emplacements', tone: 'info' },
  'goods-lost': { text: 'Chargement tombé : arrête-toi et balise la zone', tone: 'warning' },
  'pallet-broken': { text: 'Palette cassée : arrête-toi et balise la zone', tone: 'warning' },
  'rack-touched': { text: 'Choc léger dans le palettier : rien de cassé, recule doucement', tone: 'info' },
  'rack-hit': { text: 'Choc dans le palettier : arrête-toi et signale-le, il peut s’effondrer', tone: 'warning' },
  'rack-collapsed': { text: 'Palettier effondré : reste dans le chariot, puis fais évacuer la zone', tone: 'warning' },
  'mission-picked': { text: 'Palette scannée : achemine-la vers l’emplacement vert', tone: 'success' },
  'mission-done': { text: 'Mission WMS validée ! Nouvelle mission assignée', tone: 'success' },
  'mission-wrong': { text: 'Mauvais emplacement pour la mission WMS : dépose-la sur la balise verte', tone: 'warning' },
  'order-line-done': { text: 'Ligne terminée : remonte (E) et file vers l’adresse suivante', tone: 'success' },
  'order-ready-control': { text: 'Picking terminé ! Direction zone CONTRÔLE au nord', tone: 'success' },
  'order-controlled': { text: 'Contrôle pondéral & scan OK ! Passe à la filmeuse (EMBALLAGE)', tone: 'success' },
  'order-wrapped': { text: 'Palette filmée ! Direction ÉTIQUETAGE pour poser le SSCC', tone: 'success' },
  'order-labeled': { text: 'Étiquette SSCC posée ! Dépose en zone EXPÉDITION', tone: 'success' },
  'order-done': { text: 'Commande expédiée ! Nouvel ordre de préparation reçu', tone: 'success' },
}

const TOUCH_NOTICE_MS = 4000

/** Most urgent thing the driver should know right now. */
function useAdvice(): Advice | null {
  const { telemetry: t, keyOn, parkingBrake, seatBelt, notice, vehicleType, pickerState } = useGameStore()
  if (vehicleType === 'cat1a' && pickerState.onFoot) {
    if (pickerState.carryingCarton) {
      return pickerState.nearPrepPallet
        ? { text: 'Appuie sur F pour poser le carton sur ta palette', tone: 'success' }
        : { text: 'Rapporte le carton sur la palette arrière de ton préparateur', tone: 'info' }
    }
    if (pickerState.nearTargetPallet) return { text: 'Appuie sur F pour prélever et scanner un carton', tone: 'success' }
    if (pickerState.nearPicker) return { text: 'Appuie sur E pour remonter sur le préparateur', tone: 'info' }
    return { text: 'Approche-toi de la palette orange pour prélever (F) ou reviens au chariot (E)', tone: 'info' }
  }
  const moving = Math.abs(t.speedKmh) > 2
  // First what keeps the truck from moving: otherwise the keyboard seems dead.
  if (vehicleType !== 'cat1a' && !seatBelt) return { text: 'Boucle ta ceinture (B)', tone: moving ? 'warning' : 'info' }
  if (!keyOn) return { text: 'Mets le contact (K)', tone: 'info' }
  if (parkingBrake) return { text: 'Desserre le frein de parc (P)', tone: 'info' }
  if (notice && (notice === 'rack-touched' || NOTICES[notice].tone === 'warning')) return NOTICES[notice]
  if (vehicleType === 'cat1a') {
    if (pickerState.inProcessZone) {
      const stage = useGameStore.getState().pickingOrder?.stage
      const prompt: Record<string, string> = {
        control: 'Appuie sur F pour valider le contrôle qualité & poids',
        wrapping: 'Appuie sur F pour lancer le filmage de la palette',
        labeling: 'Appuie sur F pour imprimer et coller l’étiquette SSCC',
        expedition: 'Appuie sur F pour valider la mise en expédition',
      }
      if (stage && prompt[stage]) return { text: prompt[stage], tone: 'success' }
    }
    if (notice) return NOTICES[notice]
    return null
  }
  if (t.batteryPercent <= 20) return { text: 'Batterie à 20 % : levée coupée, il faut recharger', tone: 'warning' }
  if (t.aboveSlot) return { text: 'Palette bien placée : arrête-toi et descends (F)', tone: 'success' }
  if (moving && t.forkHeightCm > TRAVEL_HEIGHT_CM + TRAVEL_HEIGHT_TOLERANCE_CM)
    return { text: 'Fourches trop hautes pour rouler : environ 15 cm du sol', tone: 'warning' }
  if (t.loadKg > 0 && moving && t.tiltDeg < 1)
    return { text: 'Incline le mât en arrière pour transporter la charge (T)', tone: 'warning' }
  if (t.loadKg === 0 && t.engagement === 'partial')
    return { text: 'Fourches pas assez engagées : avance jusqu’au talon', tone: 'warning' }
  if (t.loadKg === 0 && t.engagement === 'ready' && notice === null)
    return { text: 'Fourches engagées à fond : lève (R)', tone: 'success' }
  if (notice) return NOTICES[notice]
  return null
}

function Lamp({ on, label, tone }: { on: boolean; label: string; tone: 'red' | 'amber' | 'green' }) {
  return <span className={`lamp ${on ? `lamp-${tone}` : ''}`}>{label}</span>
}

function TipOver() {
  const restart = useGameStore((s) => s.restart)
  return (
    <main className="panel panel-menu" role="alert">
      <h1>Le chariot s’est renversé</h1>
      <p>
        Dans ce cas, ne saute jamais : reste attaché, tiens le volant, cale tes pieds et penche-toi du côté opposé à la
        chute.
      </p>
      <p>Pour l’éviter : fourches basses, mât incliné en arrière, et ralentis avant de tourner.</p>
      <button className="primary" onClick={restart}>
        Recommencer
      </button>
    </main>
  )
}

export function Hud() {
  const { telemetry: t, keyOn, parkingBrake, seatBelt, cameraMode, vehicleType, pickerState } = useGameStore()
  const advice = useAdvice()
  const tipped = useGameStore((s) => s.tipped)
  const notice = useGameStore((s) => s.notice)
  const setNotice = useGameStore((s) => s.setNotice)
  useEffect(() => {
    if (
      notice !== 'rack-touched' &&
      notice !== 'mission-picked' &&
      notice !== 'mission-done' &&
      notice !== 'mission-wrong' &&
      notice !== 'order-line-done' &&
      notice !== 'order-ready-control' &&
      notice !== 'order-controlled' &&
      notice !== 'order-wrapped' &&
      notice !== 'order-labeled' &&
      notice !== 'order-done'
    )
      return
    const timer = setTimeout(() => setNotice(null), TOUCH_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, setNotice])
  const creep = useGameStore((s) => s.creep)
  return (
    <>
      {tipped && <TipOver />}
      {!tipped && <Minimap />}
      {!tipped && <WmsTerminal />}
      {advice && !tipped && (
        <div className={`advice advice-${advice.tone}`} role="status">
          {advice.text}
        </div>
      )}
      <div className="hud">
        <div className="hud-speed">
          <strong>{decimal(Math.abs(t.speedKmh), 1)}</strong> km/h
          <span className="hud-direction">{t.speedKmh <= -0.5 ? 'Marche arrière' : creep ? 'Vitesse lente' : ''}</span>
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
          {vehicleType !== 'cat1a' ? (
            <Lamp on={!seatBelt} label="Ceinture B" tone="amber" />
          ) : (
            <Lamp on={pickerState.onFoot} label={pickerState.onFoot ? 'À pied E' : 'En poste E'} tone="amber" />
          )}
        </div>
      </div>
      <div className="hud-keys">
        {vehicleType === 'cat1a' ? (
          <>
            <p>
              <b>Z S Q D</b> {pickerState.onFoot ? 'marcher' : 'conduire'} · <b>E</b> descendre / remonter · <b>F</b> prélever / valider
            </p>
            <p>
              <b>Maj</b> vitesse lente · <b>Espace</b> frein · <b>H</b> klaxon
            </p>
          </>
        ) : vehicleType === 'cat5' ? (
          <>
            <p>
              <b>Z S Q D</b> conduire · <b>Maj</b> vitesse lente · <b>Espace</b> frein · <b>H</b> klaxon
            </p>
            <p>
              <b>R F</b> lever (6,3 m) · <b>Y U</b> avancer / rétracter mât · <b>T G</b> incliner
            </p>
          </>
        ) : (
          <>
            <p>
              <b>Z S Q D</b> conduire · <b>Maj</b> vitesse lente · <b>Espace</b> frein · <b>H</b> klaxon
            </p>
            <p>
              <b>R F</b> lever, descendre · <b>T G</b> incliner arrière, avant
            </p>
          </>
        )}
        <p>
          <b>Souris</b> cliquer-glisser pour tourner la vue · <b>Molette</b> zoom · <b>V</b> regarder derrière
        </p>
        <p>
          <b>C</b> vue : {CAMERA_LABELS[cameraMode]} · <b>F2</b> réglages · <b>⌫</b> recommencer · <b>Échap</b> menu
        </p>
      </div>
    </>
  )
}
