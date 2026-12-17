/**
 * Start-of-shift checks, after INRS ED 766 § 3.1, 4.2 and 4.4.
 * Camera positions are in the truck's frame (+X left, +Z forward), metres.
 */
export type DefectId =
  | 'vgp-expired'
  | 'plate-missing'
  | 'tyre-damaged'
  | 'oil-stain'
  | 'cylinder-leak'
  | 'hose-damaged'
  | 'chain-slack'
  | 'fork-unlocked'
  | 'battery-low'
  | 'horn-dead'

export interface InspectionPoint {
  id: string
  title: string
  instruction: string
  defect: DefectId
  /** Shown in the report when the defect was present. */
  defectLabel: string
  camera: { position: [number, number, number]; target: [number, number, number] }
}

export const INSPECTION_POINTS: readonly InspectionPoint[] = [
  {
    id: 'documents',
    title: 'Documents du chariot',
    instruction: 'Lis la date de la dernière vérification générale périodique (VGP). Elle est semestrielle.',
    defect: 'vgp-expired',
    defectLabel: 'VGP dépassée : plus de 6 mois',
    camera: { position: [2.6, 1.9, 2.8], target: [0, 0.9, 0] },
  },
  {
    id: 'plate',
    title: 'Plaque de charge',
    instruction: 'Elle doit être présente et lisible sur le tableau de bord.',
    defect: 'plate-missing',
    defectLabel: 'Plaque de charge absente',
    camera: { position: [-0.12, 1.52, 0.5], target: [-0.2, 1.03, 0.79] },
  },
  {
    id: 'tyres',
    title: 'Bandages',
    instruction: 'Regarde l’état des bandages : coupures, morceaux arrachés.',
    defect: 'tyre-damaged',
    defectLabel: 'Bandage avant gauche arraché',
    camera: { position: [1.75, 0.65, 1.55], target: [0.5, 0.3, 0.8] },
  },
  {
    id: 'floor',
    title: 'Sol sous le chariot',
    instruction: 'Cherche une tache d’huile.',
    defect: 'oil-stain',
    defectLabel: 'Tache d’huile sous le chariot',
    camera: { position: [2.1, 0.9, -0.9], target: [0.5, 0, -0.05] },
  },
  {
    id: 'cylinders',
    title: 'Vérins de levage',
    instruction: 'Aucune trace d’huile sur les tiges ni les corps de vérin.',
    defect: 'cylinder-leak',
    defectLabel: 'Fuite sur le vérin de levage gauche',
    camera: { position: [0, 1.72, 0.42], target: [0.2, 1.55, 1.03] },
  },
  {
    id: 'hoses',
    title: 'Flexibles hydrauliques',
    instruction: 'Pas de coupure, de hernie ni de suintement sur les flexibles du mât.',
    defect: 'hose-damaged',
    defectLabel: 'Flexible hydraulique gonflé (hernie)',
    camera: { position: [0.14, 1.62, 1.85], target: [0.02, 1.42, 1.15] },
  },
  {
    id: 'chains',
    title: 'Chaînes de levage',
    instruction: 'Les deux chaînes doivent être tendues de la même façon.',
    defect: 'chain-slack',
    defectLabel: 'Chaîne de levage droite détendue',
    camera: { position: [-0.22, 1.5, 2.15], target: [0, 1.2, 1.15] },
  },
  {
    id: 'forks',
    title: 'Bras de fourche',
    instruction: 'Ils doivent être parallèles, au même niveau et verrouillés sur le tablier.',
    defect: 'fork-unlocked',
    defectLabel: 'Bras de fourche droit déverrouillé et de travers',
    camera: { position: [0, 1.15, 3.9], target: [0, 0.2, 1.5] },
  },
  {
    id: 'battery',
    title: 'Charge de la batterie',
    instruction: 'Lis la jauge sur l’afficheur. On ne descend pas sous 20 % (décharge maximale de 80 %).',
    defect: 'battery-low',
    defectLabel: 'Batterie à recharger avant usage',
    camera: { position: [0.27, 1.48, 0.3], target: [0.3, 1.12, 0.76] },
  },
  {
    id: 'horn',
    title: 'Avertisseur sonore',
    instruction: 'Appuie sur H : le klaxon doit sonner.',
    defect: 'horn-dead',
    defectLabel: 'Klaxon hors service',
    camera: { position: [0.1, 1.7, -0.35], target: [0, 1.05, 0.6] },
  },
]

export type Answer = 'ok' | 'defect'

/** Picks 0 to 2 distinct defects. About one shift in four starts with a sound truck. */
export function drawDefects(random: () => number = Math.random): DefectId[] {
  const roll = random()
  const count = roll < 0.25 ? 0 : roll < 0.7 ? 1 : 2
  const pool = INSPECTION_POINTS.map((p) => p.defect)
  const picked: DefectId[] = []
  for (let i = 0; i < count; i++) picked.push(...pool.splice(Math.floor(random() * pool.length), 1))
  return picked
}

export interface InspectionReport {
  found: InspectionPoint[]
  missed: InspectionPoint[]
  falseAlarms: InspectionPoint[]
  /** A truck with any safety defect must not be used (ED 766 § 4.1). */
  truckUsable: boolean
}

export function gradeInspection(
  answers: Readonly<Record<string, Answer>>,
  defects: readonly DefectId[],
): InspectionReport {
  const present = (p: InspectionPoint) => defects.includes(p.defect)
  const flagged = (p: InspectionPoint) => answers[p.id] === 'defect'
  return {
    found: INSPECTION_POINTS.filter((p) => present(p) && flagged(p)),
    missed: INSPECTION_POINTS.filter((p) => present(p) && !flagged(p)),
    falseAlarms: INSPECTION_POINTS.filter((p) => !present(p) && flagged(p)),
    truckUsable: defects.length === 0,
  }
}
