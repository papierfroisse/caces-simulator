# Audit Complet & Roadmap — Simulateur d’Entrepôt 3PL & CACES R489

> **Dernière mise à jour** : 17 décembre 2026 (branche `feat/warehouse`, commit de base `1fb6737`).
> **Cap produit validé** : le cœur du projet est un **simulateur complet d’entrepôt logistique 3PL** (flux réels, WMS, préparation de commandes, réassort, quais, KPI OTIF) avec un **rendu photoréaliste temps réel** et de **vrais modèles 3D de chariots**. La partie **CACES R489** reste intégrée en **mode Tuto / Entraînement** optionnel.

---

## 1. Audit exhaustif de l’existant

### 1.1 Santé technique vérifiée
| Contrôle | État | Détail |
|---|---|---|
| TypeScript (`tsc -b`) | ✅ 0 erreur | Mode strict |
| Lint (`oxlint`) | ✅ 0 warning / 0 erreur | 76 fichiers analysés |
| Tests unitaires (`vitest run`) | ✅ 57 / 57 passés | 11 fichiers de tests (conduite, mât, batterie, engagement, casse, racks, inspection, missions WMS, picking 5 étapes) |
| Build production (`vite build`) | ✅ OK | ~800–900 ms |
| Runtime navigateur (`http://localhost:5173/`) | ✅ 0 erreur console | Testé sur Cat. 1A, Cat. 3 et Cat. 5 (y compris crash-test plein gaz dans les racks à 13,8 km/h) |
| Outils locaux | ✅ Prêts | Blender **5.3.1** installé (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`) |

### 1.2 Ce qui est construit et fonctionnel

#### A. Entrepôt 3D & Rendu Studio PBR
- **Plan de hall 152 m × 82 m** ([layout.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/layout.ts), [Warehouse.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/Warehouse.tsx)) :
  - **20 allées de palettiers** (40 racks × 15 travées × 5 niveaux, picking niv. 0–1 + réserve niv. 2–4).
  - **Allée transversale en tunnel (`bay = 7`, `z = 1`)** ouverte sous les 20 rangées de racks (niveaux 0–1 praticables, niveaux 2–4 en pont au-dessus).
  - **10 quais au sud** dont 6 équipés de **semi-remorques praticables** (caméra corrigée pour suivre à l’intérieur des remorques).
  - **5 zones process au nord** ([ProcessZones.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/ProcessZones.tsx)) : *Départ Prépa*, *Contrôle* (balance + borne écran), *Emballage* (**filmeuse rotative 3D** animée), *Étiquetage* (imprimantes thermiques SSCC), *Expédition*.
  - **Bande école CACES** isolée à l’ouest (`SCHOOL`).
- **Rendu PBR & Post-Processing** ([textures.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/engine/textures.ts), [Lighting.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/Lighting.tsx), [PostEffects.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/PostEffects.tsx), [Fittings.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/Fittings.tsx)) :
  - Textures procédurales PBR complètes (**Albedo + Normal + Roughness**) : béton lissé 1024px (joints, traces de pneus), cartons 512px (scotch brillant, étiquettes SSCC + codes-barres, pictogrammes), bois palette Europe, film étirable `clearcoat`.
  - **Reflets temps réel au sol** (`MeshReflectorMaterial` 512px) renvoyant les rangées de LED, les racks, les balises et les feux rouges.
  - **ACES Filmic** + HDRI industriel + **Bloom HDR sélectif** + **Vignette** + **14 grandes fenêtres verticales de nuit** en bout de hall.
  - **Streaming physique** (`LoadSystem.ts` rayon 7 m + `FarStock.ts` instancié), casse réaliste (film, cartons écrasables, palettes bois en 20 pièces, racks déformables/effondrables dans `RackSystem.ts` avec emprunts WASM sécurisés).
  - **Trafic IA ambiant** ([AiTraffic.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/AiTraffic.tsx)) : 2 chariots autonomes avec croix rouges au sol.

#### B. Véhicules & Audio
- **Préparateur de commandes Cat. 1A** ([OrderPicker.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/OrderPicker.tsx), [Cat1AGlbModel.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/model/Cat1AGlbModel.tsx)) :
  - Contrôleur Rapier direct ultra-stable, mode **à pied (`E`)** avec caméra FPS pour prélever/scanner les cartons (`F`) et les empiler sur la palette arrière (remplissage visuel carton par carton + **filmage 3D** + **étiquette SSCC**), lasers rouges + BlueSpot, vue poste debout (`C`).
- **Chariot à mât rétractable Cat. 5** ([ReachTruck.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/ReachTruck.tsx), [ReachTruckModel.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/model/ReachTruckModel.tsx)) :
  - Cabine latérale à 90°, arceau haute visibilité, mât triplex **jusqu’à 6,30 m** (`R`/`F`) + **rétraction/avancée sur rails** (`Y`/`U`) + inclinaison (`T`/`G`), fourches dynamiques intégrées (crash Rapier au contact résolu et testé à 60 FPS).
- **Chariot frontal électrique 2,5 t Cat. 3** ([Truck.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/Truck.tsx), [TruckModel.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/vehicle/model/TruckModel.tsx)) :
  - Physique `ecctrl` complète (direction arrière, ballast dynamique, détection renversement, coupure levée batterie 20 %, tableau de bord dynamique, plaque de charge).
- **Audio procédural Web Audio** ([truckAudio.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/engine/truckAudio.ts), [sounds.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/engine/sounds.ts), [horn.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/engine/horn.ts)) :
  - Moteur électrique, pompe hydraulique modulée par la charge, bip de marche arrière, claquement des joints de dalles béton tous les 4 m, klaxon, chocs bois/carton/acier et bips scan Zebra.

#### C. WMS, Boucle 3PL & UI
- **Catalogue multi-secteurs & Missions WMS Cat. 3 / Cat. 5** ([catalog.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/wms/catalog.ts), [missions.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/wms/missions.ts)) : Réception quai → Stock, Réassort Réserve (niveaux 2 à 4) → Picking, Sortie Stock → Expédition.
- **Chaîne Picking 5 étapes Cat. 1A** ([pickingOrders.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/wms/pickingOrders.ts)) : Ordres 3 lignes triés par allées croissantes + SSCC 18 chiffres + chrono ***cut-off*** + KPI **OTIF %** + validation `Picking → Contrôle → Filmage 3D → Étiquetage SSCC → Expédition`.
- **HUD & Navigation** ([WmsTerminal.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/ui/WmsTerminal.tsx), [Minimap.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/ui/Minimap.tsx), [MissionMarkers.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/game/world/MissionMarkers.tsx), [Hud.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/ui/Hud.tsx), [StartOfShift.tsx](file:///e:/Dev/Projects/active/caces-simulator/src/ui/StartOfShift.tsx)) : terminal embarqué, minimap temps réel, balises 3D, retour menu (`Échap`), `SceneBoundary` de sécurité.
- **Tuto CACES** : Prise de poste 10 points INRS ED 766 ([inspection.ts](file:///e:/Dev/Projects/active/caces-simulator/src/game/exercises/inspection.ts)) + zone école.

#### D. Documentation métier & Références studio
- [CHAINE-LOGISTIQUE-TERRAIN.md](file:///e:/Dev/Projects/active/caces-simulator/docs/CHAINE-LOGISTIQUE-TERRAIN.md) : analyse complète des 8 macro-processus 3PL, KPI, modèle WMS cible.
- [DOSSIER-CHARIOTS-BLENDER.md](file:///e:/Dev/Projects/active/caces-simulator/docs/DOSSIER-CHARIOTS-BLENDER.md) : bible de production 3D (cotes VDI 2198, hiérarchie de nœuds animables, matériaux PBR).
- 3 rendus studio 3/4 (`docs/reference/renders/`) + 3 planches multi-angles (`docs/reference/blueprints/`).

---

## 2. Audit des limites, dettes techniques & points à corriger

| Priorité | Sujet | Constat actuel | Action requise |
|---|---|---|---|
| **P0 (Bloquant qualité)** | **Modèles 3D des 3 chariots** | Les modèles générés par script Python (`build_cat1a.py`, primitives Three.js) ont un rendu trop « blocs/LEGO » comparé aux planches de référence [cat1a-turnaround.jpg](file:///e:/Dev/Projects/active/caces-simulator/docs/reference/blueprints/cat1a-turnaround.jpg), [cat5-turnaround.jpg](file:///e:/Dev/Projects/active/caces-simulator/docs/reference/blueprints/cat5-turnaround.jpg), [cat3-turnaround.jpg](file:///e:/Dev/Projects/active/caces-simulator/docs/reference/blueprints/cat3-turnaround.jpg). | Obtenir de **vrais meshes sculptés** (Image → 3D via **Meshy / Tripo 3D** à partir de nos 3 rendus studio, **ou** modèles gratuits **Sketchfab**), puis les **nettoyer, découper en nœuds animables et optimiser dans Blender 5.3**. |
| **P1 (Perf sans downgrade)** | **5 440 RigidBodies dans `RackSystem.ts`** | Tous les cadres et lisses des 40 racks sont créés d’un coup dans Rapier au montage → lourd au chargement et sur le broad-phase. | Streamer ou regrouper les colliders des racks lointains (comme `LoadSystem.ts`) tout en gardant la déformation/effondrement à proximité du joueur. |
| **P1 (Perf sans downgrade)** | **62 panneaux individuels dans `Fittings.tsx`** | Chaque panneau crée 1 texture canvas + 3 meshes (~186 draw calls). | Passer sur un atlas de texture unique ou `InstancedMesh`. |
| **P2 (Polish visuel)** | **PointLight rouge sur Cat. 1A** | La `pointLight` rouge (`intensity={14}` à `y=0.34, z=0.1`) surexpose l’arrière du capot orange. | La descendre / reculer légèrement (`intensity={7}`, `y=0.20, z=-0.45`) pour éclairer uniquement le sol et les racks. |
| **P2 (Propreté repo)** | **GLB prototypes inutilisés** | `public/models/cat1a.glb`, `cat3.glb`, `cat5.glb` et `scripts/build_vehicles_glb.py` sont des prototypes statiques obsolètes. | Les supprimer dès l’intégration des vrais `.glb` sculptés & riggés. |
| **P2 (Gameplay 3PL)** | **Stock vivant & flux en cascade** | Les missions WMS sont encore générées indépendamment (un picking ne vide pas vraiment le stock de l’alvéole et ne déclenche pas automatiquement un réassort Cat. 5). | Implémenter le registre central `LogisticUnit` (SSCC, qté cartons, lot, DLC, statut) partagé entre Cat. 1A, Cat. 5 et Cat. 3. |

---

## 3. Roadmap complète (où on en est → jusqu’au simulateur 3PL final)

### Jalon 0 — Socle, Entrepôt 20 allées & Rendu Studio PBR — ✅ FAIT
- [x] Physique véhicule Rapier, 4 caméras (incluant intérieur remorques), prise de poste 10 points.
- [x] Hall 152 m × 82 m, 20 allées, allée transversale en tunnel, 10 quais (6 remorques), 5 zones process.
- [x] Textures PBR (Albedo + Normal + Roughness), reflets sol temps réel (`MeshReflectorMaterial` 512px), ACES Filmic, Bloom + Vignette, fenêtres de nuit, trafic IA.
- [x] 3 engins jouables (Cat. 1A + mode à pied, Cat. 5 mât 6,30 m, Cat. 3 frontal), audio procédural, WMS + chaîne process 5 étapes + OTIF/*cut-off*.

### Jalon 1 — Vrais modèles 3D photoréalistes des 3 chariots (Blender 5.3) — 🟡 EN COURS (Reprise demain !)
- [x] Étude VDI 2198 + dossier de production ([DOSSIER-CHARIOTS-BLENDER.md](file:///e:/Dev/Projects/active/caces-simulator/docs/DOSSIER-CHARIOTS-BLENDER.md)).
- [x] 3 rendus studio 3/4 + 3 planches multi-angles générés (`docs/reference/`).
- [x] Blender 5.3 installé + architecture `Cat1AGlbModel` prête pour nœuds animés.
- [ ] **Importer / générer les 3 vrais meshes sculptés** (via **Meshy / Tripo 3D** depuis nos 3 rendus studio, ou modèles **Sketchfab**).
- [ ] **Nettoyage & rigging dans Blender 5.3** (suppression logos éventuels, décimation propre 15k–25k tris, découpage des nœuds animables : `Chassis`, `SteeringPivot`, `ReachCarriage`, `MastOuter/Middle/Inner`, `Carriage`, sans doubler les 4 roues sur Cat. 3).
- [ ] Intégrer `cat1a_rigged.glb`, `cat5_rigged.glb`, `cat3_rigged.glb` et vérifier visuellement en 3/4 + vue cabine à 60 FPS.

### Jalon 2 — Vrai WMS vivant & Quais / Chargement camions (Étape 2–3 de la doc 3PL) — ⬜ À FAIRE
- [ ] **Registre de stock vivant (`src/game/wms/inventory.ts`)** : chaque palette possède SSCC, SKU, quantité cartons réelle, lot, DLC (**FEFO**), statut (`receiving | quarantine | available | reserved | packed | shipped`).
- [ ] **Flux en cascade entre métiers** : vider un emplacement picking en Cat. 1A déclenche automatiquement un **réassort urgent** pour le Cat. 5 ; valider en Expédition génère une palette prête à charger en quai pour le Cat. 3.
- [ ] **Quais vivants (YMS)** : planning d’arrivées/départs camions avec chrono *cut-off*, feux de quai rouge/vert, **chargement réel des remorques** (ordre LIFO tournée) et **Cross-Docking** direct.
- [ ] **Aléas terrain** : palettes abîmées / lots périmés à isoler en **Quarantaine**, **clé de contrôle 2 chiffres** sur les lisses, **inventaire tournant** (*cycle counting*), et **bilan de journée 3PL** (OTIF, productivité, fiabilité stock, sécurité HSE).

### Jalon 3 — Optimisation perf (60 FPS constants sans perte visuelle) — ⬜ À FAIRE
- [ ] Optimiser `RackSystem.ts` (streaming / regroupement des colliders hors rayon proche).
- [ ] Optimiser `Fittings.tsx` (atlas de textures + `InstancedMesh` pour les 62 panneaux).
- [ ] Panneau réglages graphiques optionnel (reflets, post-processing) dans `F2` sans jamais dégrader le profil haute qualité par défaut.

### Jalon 4 — Enrichissement Tuto CACES & Finitions — ⬜ À FAIRE
- [ ] Moteur de **scoring examinateur CACES** (`src/game/scoring/`) : fautes temps réel (fourches hautes, klaxon intersections, inclinaison, chocs) + écran résultat pour le mode tuto.
- [ ] **Mode QCM Théorie R489** (`src/theory/`) : banque de questions chronométrée avec corrections expliquées.
- [ ] **Cat. 6 (optionnel)** : préparateur 2e niveau à plateforme élevable (`1,20 m`) pour picker au niveau 1.
- [ ] Déploiement build statique (Coolify / VPS) pour lien de démo partageable.

---

## 4. Point de reprise exact pour demain

Au démarrage de la prochaine session, on reprend directement au **Jalon 1** :
1. **Choisir la source des 3 vrais meshes sculptés** :
   - **Option A (recommandée)** : activer le plugin **Meshy** ou **Tripo 3D** (ou passer nos 3 fichiers `docs/reference/renders/*.jpg` sur meshy.ai / tripo3d.ai) pour générer les 3 `.glb` fidèles aux rendus studio.
   - **Option B** : déposer 3 modèles gratuits Sketchfab (`.glb` / `.fbx` / `.blend`) dans `public/models/raw/`.
2. **Passer les 3 modèles dans Blender 5.3** pour les nettoyer, calibrer à l’échelle VDI 2198, découper les nœuds animables (`Chassis`, `Steering`, `ReachCarriage`, `Mast`, `Carriage`) et exporter les `.glb` finaux.
3. **Vérifier en live** (Cat. 1A, Cat. 5, Cat. 3) puis enchaîner sur le **Jalon 2 (Registre de stock vivant + Quais & Chargement camions)**.
