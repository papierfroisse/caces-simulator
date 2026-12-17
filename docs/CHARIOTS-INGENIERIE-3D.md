# Ingénierie 3D des Chariots — Spécifications VDI 2198 & Modélisation

> Références réelles utilisées uniquement pour les **proportions, cotes VDI 2198, cinématique et détails mécaniques**.
> **Règle projet** : modèles 100 % génériques, aucune marque ni logo réel.

---

## 1. Préparateur de commandes au sol — Catégorie R489 1A
*Références terrain France : Toyota BT Optio OSE250, Jungheinrich ECE 225, Fenwick-Linde N20, STILL OPX 20.*

| Paramètre VDI 2198 | Valeur réelle | Traduction 3D simulateur |
|---|---|---|
| Largeur hors tout ($b_1$) | 720 – 790 mm | `0,78 m` |
| Longueur fourches ($l$) | 1 150 – 2 350 mm | `1,25 m` (1 palette Europe) |
| Hauteur marchepied ($h_7$) | 130 – 138 mm | `0,135 m` (plateforme traversante) |
| Roue motrice avant | Ø 230 × 75 mm (centrale carénée) | Carénée sous le capot avant (invisible sur les flancs) |
| Galets porteurs arrière | Ø 85 × 74 mm tandem polyuréthane | Encastrés sous les pointes de fourches |
| Capacité nominale ($Q$) | 2 000 – 2 500 kg | 1 palette de préparation |

### Détails visuels clés à modéliser
- **Capot avant sculpté** avec jupe basse, pare-chocs caoutchouc enveloppant, **bandeau LED de jour blanc** et grilles d’aération latérales.
- **Plateforme traversante** (accès gauche/droite) avec tapis caoutchouc antidérapant et marchepied bas.
- **Poste de conduite debout** : colonne profilée, **volant multifonction ergonomique** (type jetPILOT / E-man), pupitre avec **porte-documents A4**, **bras articulé + terminal Zebra lumineux**, étui douchette, **barre garde-corps tubulaire noire**.
- **Dosseret capitonné** avec renforts latéraux de hanches + grille/dosseret de charge entre l’opérateur et la palette.
- **Fourches acier biseautées** avec galets tandem polyuréthane orange visibles dessous.

---

## 2. Chariot à mât rétractable (*Reach Truck*) — Catégorie R489 5
*Références terrain France : Toyota BT Reflex RRE160, Jungheinrich ETV 216i, Fenwick-Linde R16, STILL FM-X 17.*

| Paramètre VDI 2198 | Valeur réelle | Traduction 3D simulateur |
|---|---|---|
| Largeur hors tout ($b_1$) | 1 270 mm | `1,26 m` |
| Empattement ($y$) | 1 335 – 1 410 mm | `1,40 m` |
| Masse en service | 3 370 – 3 438 kg | `3 400 kg` |
| Capacité nominale ($Q$) | 1 600 kg (à 600 mm) | `1 600 kg` |
| Course de rétraction du mât | 750 – 850 mm | `0,72 m` (mât mobile sur rails dans les longerons) |
| Levée maximale ($h_3$) | 6 260 – 10 700 mm | `6,30 m` (atteint aisément les niveaux 3 à 4,5 m et 4 à 6,0 m !) |

### Détails visuels & cinématiques clés à modéliser
- **Cabine latérale (opérateur assis à 90°)** : siège suspendu orienté latéralement, accoudoir avec mini-leviers hydrauliques, petit volant 360° à boule, écran préselecteur de hauteur.
- **Protège-conducteur haute visibilité** : 3 montants profilés + toit incliné à barreaux anti-chute + 2 projecteurs LED + gyrophare ambre.
- **Longerons porteurs avant (*support arms*)** : 2 bras épais encadrant le chemin de roulement du mât, terminés par des galets polyuréthane Ø 285 mm carénés.
- **Mât triplex rétractable sur rails** : tout le mât (externe, intermédiaire, interne, vérins, chaînes, tablier et fourches) avance et recule (`Y`/`U`) et lève jusqu’à `6,30 m` (`R`/`F`).

---

## 3. Chariot frontal électrique 2,5 t — Catégorie R489 3
*Références terrain France : Toyota Traigo 80, Fenwick-Linde E25, STILL RX 60.*
Déjà modélisé avec précision dans `src/game/vehicle/model/TruckModel.tsx` (contrepoids fonte, mât duplex avec chaînes/flexibles, vérins, tableau de bord dynamique, plaque de charge, bandages).
