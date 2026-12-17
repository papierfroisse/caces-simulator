# Dossier Technique de Production 3D — Chariots d’Entrepôt (Blender → Three.js)

> **Objectif** : Bible de production studio avant modélisation dans Blender 5.3.
> Ce document rassemble l’étude terrain des chariots les plus utilisés en France, leurs **cotes VDI 2198 exactes**, leur **anatomie mécanique**, la **hiérarchie de nœuds animables Blender → Three.js**, les **matériaux PBR**, les **budgets polygones** et les **planches de référence multi-angles**.
>
> **Règle projet** : modèles 100 % génériques (livrée orange industriel / anthracite, **aucune marque ni logo réel**).

---

## 1. Étude du parc réel en France (CACES R489)

Dans les grands entrepôts logistiques 3PL et industriels en France, **5 constructeurs** représentent l’immense majorité du parc : **Toyota / BT**, **Jungheinrich**, **Fenwick (Linde)**, **STILL** et **Crown**.
Trois familles d’engins assurent plus de **85 % des flux quotidiens** :

| Cat. R489 | Rôle terrain | Références les plus répandues en France | Part d’usage typique |
|---|---|---|---|
| **Cat. 1A** | Préparateur de commandes au sol (picking colis/cartons) | **Toyota BT Optio OSE250**, **Jungheinrich ECE 225**, **Fenwick-Linde N20**, **STILL OPX 20** | Cœur de la prépa (allées niv. 0–1) |
| **Cat. 5** | Chariot à mât rétractable (stockage & réassort grande hauteur) | **Toyota BT Reflex RRE160 / RRE200**, **Jungheinrich ETV 216i**, **Fenwick-Linde R16/R20**, **STILL FM-X 17** | Stockage masse & réappro (niv. 2–5, jusqu’à 6–11 m) |
| **Cat. 3** | Chariot frontal électrique en porte-à-faux ≤ 6 t | **Toyota Traigo 80 (8FBMT25)**, **Fenwick-Linde E25**, **STILL RX 60-25**, **Jungheinrich EFG 425** | Quais, dépotage/chargement remorques, cours |

*(Évolution ultérieure : **Cat. 6** préparateur 2e niveau type BT Optio OSE250P / Cat NOL10P avec plateforme élevable jusqu’à 1,20 m).*

---

## 2. Fiche 1 — Préparateur de commandes au sol (Cat. 1A)

- **Références morphologiques** : Toyota BT Optio OSE250 / Jungheinrich ECE 225 / STILL OPX 20.
- **Planches de référence** :
  - Rendu studio 3/4 : `docs/reference/renders/cat1a-order-picker.jpg`
  - Planche 4 angles (profil / face / arrière / 3/4) : `docs/reference/blueprints/cat1a-turnaround.jpg`

### Cotes VDI 2198 de référence
| Paramètre | Cote réelle (mm) | Valeur Blender (m) |
|---|---|---|
| Capacité nominale ($Q$) | 2 500 kg | — |
| Largeur hors tout ($b_1$) | 720 – 790 mm | `0.78 m` |
| Longueur totale ($l_1$, fourches 1 150–1 250 mm) | 2 450 – 2 640 mm | `2.64 m` |
| Hauteur marchepied plateforme ($h_7$) | 130 – 138 mm | `0.135 m` |
| Hauteur hors tout console / dossier | 1 350 – 1 480 mm | `1.46 m` |
| Roue motrice avant (centrale carénée) | Ø 230 × 75 mm | `r = 0.115 m` |
| Galets stabilisateurs avant | Ø 150 × 78 mm | `r = 0.075 m` (sous jupe) |
| Galets porteurs arrière (tandem sous fourches) | Ø 85 × 74 mm | `r = 0.042 m` (polyuréthane orange) |
| Écartement extérieur fourches ($b_5$) | 540 – 560 mm | `0.56 m` |

### Détails clés qui font le réalisme
1. **Capot avant sculpté galbé** (jamais un cube plat) : flancs bombés, arête supérieure fuyante, **bandeau LED de jour blanc encastré**, pare-chocs caoutchouc épais boulonné en bas.
2. **Zéro roue visible sur les côtés** : la roue motrice est carénée sous la jupe avant ; les galets tandem polyuréthane orange sont logés **à l’intérieur de la découpe sous le bout des fourches**.
3. **Plateforme traversante basse** : accès gauche/droite dégagé, tapis caoutchouc nervuré antifatigue avec pédale/plaque homme-mort.
4. **Poste de conduite riche** : colonne inclinée, **volant papillon multifonction** (type jetPILOT / E-man) avec gâchettes pouce, **bras articulé + terminal WMS Zebra**, porte-documents A4, étui douchette, bouton arrêt d’urgence rouge, garde-corps tubulaire noir.
5. **Dosseret capitonné ergonomique** : coussin lombaire profilé + renforts latéraux de hanches + grille acier anti-chute derrière l’opérateur.

### Hiérarchie de nœuds Blender (`cat1a.glb`)
```text
Cat1A_Root                  (origine au sol y=0, centre plateforme)
├── Cat1A_Chassis           (capot, jupe, pare-chocs, plateforme, dosseret, grille, tablette, feux)
├── Cat1A_SteeringPivot     (pivot au centre du volant -> animé par steerAngle)
│   └── Cat1A_SteeringWheel (volant papillon multifonction)
├── Cat1A_Forks             (fourches biseautées + galets tandem -> levée initiale 0..0.12 m)
├── Socket_PrepPallet       (Empty à [0, 0.095, -0.84] -> palette Europe + cartons + film 3D)
├── Socket_Beacon           (Empty -> gyrophare clignotant)
└── Socket_DriverEye        (Empty à [0, 1.66, 0.18] -> caméra FPS poste debout)
```

---

## 3. Fiche 2 — Chariot à mât rétractable (*Reach Truck*, Cat. 5)

- **Références morphologiques** : Toyota BT Reflex RRE160 / Jungheinrich ETV 216i / Fenwick-Linde R16.
- **Planches de référence** :
  - Rendu studio 3/4 : `docs/reference/renders/cat5-reach-truck.jpg`
  - Planche 4 angles (profil / face / arrière / 3/4) : `docs/reference/blueprints/cat5-turnaround.jpg`

### Cotes VDI 2198 de référence
| Paramètre | Cote réelle (mm) | Valeur Blender (m) |
|---|---|---|
| Capacité nominale ($Q$) | 1 600 kg (à 600 mm) | — |
| Masse en service (avec batterie) | 3 370 – 3 438 kg | `3 400 kg` |
| Largeur hors tout ($b_1$) | 1 270 mm | `1.26 m` |
| Empattement ($y$) | 1 335 – 1 410 mm | `1.40 m` |
| Hauteur protège-conducteur ($h_6$) | 2 180 – 2 220 mm | `2.22 m` |
| Hauteur mât baissé ($h_1$) | 2 650 – 2 800 mm | `2.72 m` |
| Levée maximale ($h_3$) | 6 260 – 10 700 mm | `6.30 m` (atteint niv. 3 à 4,5 m et niv. 4 à 6,0 m) |
| Course de rétraction du mât | 750 – 850 mm | `0.72 m` |
| Galets porteurs de longerons | Ø 285 × 100 mm | `r = 0.14 m` (polyuréthane orange) |

### Détails clés qui font le réalisme
1. **Cabine assise à 90° (signature Cat. 5)** : siège suspendu profilé orienté vers la gauche, accoudoir ergonomique avec **mini-leviers hydrauliques**, **petit volant 360° à boule**, marchepied cranté d’accès latéral, écran couleur préselecteur de hauteur.
2. **Protège-conducteur asymétrique haute visibilité** : 3 montants galbés + toit incliné à barreaux anti-chute (*clear-view*) + 2 projecteurs LED + rétroviseur panoramique + gyrophare.
3. **Longerons porteurs avant (*support arms*)** : 2 bras épais en acier gris anthracite avec **rails de glissement internes** et **galets tandem polyuréthane orange carénés** en pointe.
4. **Mât triplex mobile complet** : 3 étages emboîtés (externe, intermédiaire, interne) avec vérins chromés, poulies de tête, chaînes à maillons, flexibles hydrauliques, tablier FEM + dosseret de charge + fourches biseautées.

### Hiérarchie de nœuds Blender (`cat5.glb`)
```text
Cat5_Root                   (origine au sol y=0)
├── Cat5_Chassis            (contrepoids, cabine 90°, siège, arceau, longerons + galets, feux)
├── Cat5_SteeringWheel      (pivot petit volant 360° -> animé par steerAngle)
├── Cat5_ReachCarriage      (glisse en Z de 0 à +0.72 m dans les longerons !)
│   ├── Cat5_MastOuter      (montants externes + vérins latéraux)
│   ├── Cat5_MastMiddle     (étage intermédiaire -> monte à 0.42 × overFree)
│   ├── Cat5_MastInner      (étage interne + vérin central -> monte à 0.84 × overFree)
│   └── Cat5_Carriage       (tablier + dosseret + fourches -> monte 0..6.30 m + tilt ±5°)
└── Socket_DriverEye        (Empty cabine -> vue opérateur)
```

---

## 4. Fiche 3 — Chariot frontal électrique 2,5 t (Cat. 3)

- **Références morphologiques** : Toyota Traigo 80 (8FBMT25) / Fenwick-Linde E25 / STILL RX 60-25.
- **Planches de référence** :
  - Rendu studio 3/4 : `docs/reference/renders/cat3-counterbalance.jpg`
  - Planche 4 angles (profil / face / arrière / 3/4) : `docs/reference/blueprints/cat3-turnaround.jpg`

### Cotes VDI 2198 de référence (Toyota Traigo 80 8FBMT25)
| Paramètre | Cote réelle (mm) | Valeur Blender (m) |
|---|---|---|
| Capacité nominale ($Q$) | 2 500 kg (à 500 mm) | — |
| Longueur totale ($l_1$, fourches 1 200 mm) | 3 629 mm | `3.63 m` |
| Longueur au talon des fourches ($l_2$) | 2 429 mm | `2.43 m` |
| Largeur hors tout ($b_1$) | 1 195 mm | `1.195 m` |
| Empattement ($y$) | 1 720 – 1 750 mm | `1.75 m` |
| Hauteur protège-conducteur ($h_6$) | 2 215 mm | `2.215 m` |
| Hauteur mât baissé ($h_1$) | 2 195 – 2 235 mm | `2.20 m` |
| Bandages avant / arrière | `23×9-10` / `18×7-8` | `r = 0.292 m` / `r = 0.229 m` |

### Règle cruciale d’intégration (`cat3.glb`)
**Ne jamais intégrer les 4 roues dans le mesh statique `Cat3_Chassis`** (sinon doublon avec `ShapeCastWheel` !).
Soit :
- On exporte uniquement `Cat3_Chassis` + `Cat3_MastOuter` + `Cat3_MastInner` + `Cat3_Carriage` + `Cat3_SteeringWheel`, et on garde les 4 roues physiques `WheelModel` dans `ShapeCastWheel`,
- Soit on exporte un mesh séparé `cat3_wheels.glb` (`Wheel_Front`, `Wheel_Rear`) instancié à l’intérieur des 4 `ShapeCastWheel`.

---

## 5. Standards Studio Blender 5.3 → Three.js

### Conventions techniques obligatoires
- **Origine** : `(0, 0, 0)` au niveau du sol (`Z = 0` en Blender), centré en `X`.
- **Orientation** : modéliser face vers **`+Y`** en Blender (`+Z` haut) ; à l’export glTF (`export_yup=True`), appliquer une rotation contrôlée de `180°` autour de Z avant export pour que le `.glb` regarde nativement vers **`+Z`** dans Three.js (plus besoin de `rotationY={Math.PI}` dans React !).
- **Échelle** : `1 unité Blender = 1 mètre` (toutes les transformations appliquées `Ctrl+A` avant export).
- **Topologie & shading** :
  - Modificateurs `Bevel` (angle 30°, 3–4 segments) + `Weighted Normal` + `Shade Smooth` (aucune arête rasoir).
  - **Budget cible** : `15 000 – 25 000` triangles par engin (rendu lisse de près, 60 FPS garantis).

### Palette PBR unifiée (Principled BSDF)
| Matériau | Base Color (linéaire) | Roughness | Metallic | Coat | Usage |
|---|---|---|---|---|---|
| `IndustrialOrange` | `#E4560F` | `0.26` | `0.08` | `0.85` | Carrosseries, capots, contrepoids |
| `AnthraciteBody` | `#1C2024` | `0.42` | `0.18` | `0.25` | Jupes, arceaux, consoles, longerons |
| `HeavyRubber` | `#161719` | `0.88` | `0.00` | `0.00` | Bandages, pare-chocs, tapis antifatigue |
| `SeatCushion` | `#22252A` | `0.78` | `0.00` | `0.00` | Assises, dossiers, coussins lombaires |
| `BrushedSteel` | `#80858B` | `0.30` | `0.92` | `0.00` | Fourches, moyeux, tabliers |
| `DarkMastSteel` | `#24272B` | `0.38` | `0.82` | `0.00` | Profilés de mât, vérins, grilles |
| `ChromeRod` | `#E6EAEE` | `0.08` | `1.00` | `0.00` | Tiges de vérins hydrauliques, boulons |
| `PolyRoller` | `#E06D10` | `0.40` | `0.05` | `0.30` | Galets tandem & galets de longerons |
| `LedWhite` / `AmberBeacon` / `WmsScreen` | Émissifs | `0.12` | `0.00` | `0.85` | Phares LED, gyrophares, écrans WMS (déclenchent le Bloom) |

---

## 6. Plan de production appliqué (ordre recommandé)

1. **Validation des planches multi-angles** (`docs/reference/blueprints/cat1a-turnaround.jpg`, `cat5-turnaround.jpg`, `cat3-turnaround.jpg`).
2. **Engin pilote #1 : Cat. 1A (`cat1a_rigged.glb`)** — modélisation Blender soignée avec nœuds séparés (`Cat1A_Chassis`, `Cat1A_SteeringPivot`, `Cat1A_Forks`) + chargement dans `OrderPicker.tsx` qui **anime le volant** et **conserve la palette de prépa dynamique + filmage 3D + lasers rouges**.
3. **Engin #2 : Cat. 5 (`cat5_rigged.glb`)** — nœuds séparés (`Cat5_Chassis`, `Cat5_SteeringWheel`, `Cat5_ReachCarriage`, `Cat5_MastOuter/Middle/Inner`, `Cat5_Carriage`) + binding Three.js qui **anime réellement la rétraction `Y`/`U` et la levée 6,30 m `R`/`F`** !
4. **Engin #3 : Cat. 3 (`cat3_rigged.glb`)** — carrosserie + arceau + mât duplex animable sans doubler les 4 roues `ShapeCastWheel`, en conservant le tableau de bord dynamique et les défauts de prise de poste.
