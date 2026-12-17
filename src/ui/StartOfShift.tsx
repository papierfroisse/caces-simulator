import { useMemo } from 'react'
import { drawDefects, gradeInspection, INSPECTION_POINTS, type InspectionPoint } from '../game/exercises/inspection'
import { useGameStore } from '../store/useGameStore'

export function Menu() {
  const startInspection = useGameStore((s) => s.startInspection)
  const startDriving = useGameStore((s) => s.startDriving)
  const forgiving = useGameStore((s) => s.settings.forgiving)
  const update = useGameStore((s) => s.updateSettings)
  return (
    <main className="panel panel-menu">
      <h1>Simulateur d’entrepôt</h1>
      <p>Entrepôt 20 allées, quais de chargement et terminal WMS. Choisis ton poste :</p>
      <button className="primary" onClick={() => startDriving('warehouse', 'cat1a')}>
        Préparateur de commandes (Cat. 1A · Picking)
      </button>
      <button className="primary" onClick={() => startDriving('warehouse', 'cat5')}>
        Mât rétractable (Cat. 5 · Réassort 6 m)
      </button>
      <button className="primary" onClick={() => startDriving('warehouse', 'cat3')}>
        Cariste frontal (Cat. 3 · Quais &amp; Stock)
      </button>
      <button onClick={() => startInspection(drawDefects())}>Tuto : Prise de poste CACES (10 points)</button>
      <button onClick={() => startDriving('school', 'cat3')}>Tuto : Gerbage en hauteur (zone école)</button>
      <label className="option">
        <input type="checkbox" checked={forgiving} onChange={(e) => update({ forgiving: e.target.checked })} />
        Marge d’entraînement : les petits chocs ne cassent rien
      </label>
    </main>
  )
}

/** Date of the last periodic check, shown to the driver on the first point. */
function vgpDate(expired: boolean) {
  const date = new Date()
  date.setMonth(date.getMonth() - (expired ? 8 : 3))
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function Inspection() {
  const { inspectionStep: step, answers, defects, goToStep, answer, finishInspection } = useGameStore()
  const point = INSPECTION_POINTS[step]
  const last = step === INSPECTION_POINTS.length - 1

  const choose = (choice: 'ok' | 'defect') => {
    answer(point.id, choice)
    if (last) finishInspection()
    else goToStep(step + 1)
  }

  return (
    <section className="panel panel-inspection" aria-live="polite">
      <p className="step">
        Prise de poste, point {step + 1} sur {INSPECTION_POINTS.length}
      </p>
      <h2>{point.title}</h2>
      <p>{point.instruction}</p>
      {point.id === 'documents' && (
        <p className="document">
          Dernière VGP : <b>{vgpDate(defects.includes('vgp-expired'))}</b>
        </p>
      )}
      <div className="buttons">
        <button onClick={() => choose('ok')}>Conforme</button>
        <button className="danger" onClick={() => choose('defect')}>
          Défaut
        </button>
      </div>
      {step > 0 && (
        <button className="link" onClick={() => goToStep(step - 1)}>
          Revenir à « {INSPECTION_POINTS[step - 1].title} »
          {answers[INSPECTION_POINTS[step - 1].id] === 'defect' ? ' (défaut signalé)' : ''}
        </button>
      )}
    </section>
  )
}

function Findings({ title, points, describe }: { title: string; points: InspectionPoint[]; describe: (p: InspectionPoint) => string }) {
  if (points.length === 0) return null
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {points.map((p) => (
          <li key={p.id}>{describe(p)}</li>
        ))}
      </ul>
    </>
  )
}

export function InspectionReport() {
  const { answers, defects, startInspection, startDriving } = useGameStore()
  const report = useMemo(() => gradeInspection(answers, defects), [answers, defects])
  const perfect = report.missed.length === 0 && report.falseAlarms.length === 0
  return (
    <main className="panel panel-menu">
      <h1>{perfect ? 'Bonne prise de poste' : 'Prise de poste à revoir'}</h1>
      <Findings title="Défauts trouvés" points={report.found} describe={(p) => p.defectLabel} />
      <Findings title="Défauts manqués" points={report.missed} describe={(p) => p.defectLabel} />
      <Findings title="Signalés à tort" points={report.falseAlarms} describe={(p) => p.title} />
      <p>
        {report.truckUsable
          ? 'Ce chariot n’avait aucun défaut : tu peux l’utiliser.'
          : 'Un chariot avec un défaut de sécurité ne s’utilise pas : préviens ton responsable et note-le dans le carnet d’entretien. On te donne un autre chariot.'}
      </p>
      <button className="primary" onClick={() => startDriving()}>
        {report.truckUsable ? 'Prendre le volant' : 'Prendre le volant de l’autre chariot'}
      </button>
      <button onClick={() => startInspection(drawDefects())}>Refaire une prise de poste</button>
    </main>
  )
}
