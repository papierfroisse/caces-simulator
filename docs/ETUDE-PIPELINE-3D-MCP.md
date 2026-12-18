# Étude Pipeline 3D Photoréaliste & MCP (Blender · Unreal Engine 5 · Web)

> Synthèse des workflows réels qui fonctionnent en 2025–2026 (retours `r/blender`, `r/aigamedev`, `r/unrealengine`, `r/ClaudeAI`) pour obtenir un **vrai rendu photoréaliste** de chariots et d’entrepôt, sans tomber dans le piège des primitives codées à la main.

---

## 1. Diagnostic : pourquoi le code procédural (`bpy` / Three.js) plafonne

- Demander à un LLM de construire un véhicule industriel complexe en empilant des cubes/cylindres (`primitive_cube_add` / `box()`) donne **toujours** un rendu anguleux type « blocs/LEGO », même avec des biseaux.
- En studio (et dans les setups Reddit qui sortent des rendus photoréalistes), l’IA via **MCP** ne sculpte **jamais** une carrosserie complexe à l’aveugle : elle **orchestre** des outils spécialisés (CAO/Image-to-3D, textures PBR 4K scannées, rigging, éclairage, vérifications visuelles).

---

## 2. Le pipeline hybride qui marche vraiment (4 maillons)

### Maillon 1 — Obtenir une vraie géométrie sculptée (3 sources pro)
1. **Bibliothèques CAO industrielles (`GrabCAD`, `BIMobject`)** — *Meilleure précision mécanique* :
   - Fichiers `.STEP` / `.IGES` / `.OBJ` modélisés par des ingénieurs (vraies courbes de capot, mât triplex, poulies, chaînes, vérins, galets).
   - **Workflow** : téléchargement → conversion/import dans **Blender 5.3** → suppression de tout logo/marque → décimation propre (15k–35k tris) → séparation des nœuds mobiles (`Chassis`, `Mast`, `Carriage`, `Forks`, `Wheels`).
2. **Image → 3D multi-vues (`Hyper3D Rodin Gen-2.5`, `Meshy`, `Tripo 3D`, `Hunyuan3D`)** — *Le plus rapide sur-mesure* :
   - **Hyper3D Rodin** : référence actuelle pour les *hero assets* (meilleure finesse de surface et textures PBR).
   - **Meshy** : très stable pour la production régulière (mode *Smart Mesh / Quads*, plugin Blender direct).
   - **Règle d’or Reddit** : toujours activer le mode *Quads / Low-Poly* avant import et nettoyer la topologie dans Blender avant de toucher aux matériaux.
3. **Bibliothèques d’assets scannés (`Fab / Quixel Megascans`, `Poly Haven`, `Sketchfab`)** :
   - Béton industriel 4K, métal peint/rayé, bois de palette, cartons scannés, HDRI d’entrepôt réels.

### Maillon 2 — Blender 5.3 + `blender-mcp` (Nettoyage, Rigging & Shaders PBR)
Ce que **`blender-mcp`** fait excellemment bien :
- Importer les assets (Poly Haven, Hyper3D Rodin, Sketchfab, fichiers locaux `.STEP`/`.FBX`/`.GLB`).
- Ajuster les dimensions exactes VDI 2198, poser les origines au sol `(0,0,0)`, séparer et nommer les pièces mobiles.
- Appliquer des matériaux PBR 4K (albedo + normal + roughness + AO).
- Boucler visuellement avec `get_viewport_screenshot` pour corriger proportions, éclairage et matériaux.

### Maillon 3 — Choix du moteur cible : Unreal Engine 5 vs Web (Three.js)

| Critère | **Unreal Engine 5** (Lumen + Nanite + Fab) | **Web Three.js / R3F** (notre base actuelle) |
|---|---|---|
| **Photoréalisme** | ★★★★★ Cinéma / simulateur pro (illumination globale Lumen, Nanite sans LOD, Megascans) | ★★★☆☆ Très bon pour du web, mais limité par WebGL |
| **Physique véhicules & palettes** | ★★★★★ Chaos Physics natif (véhicules, empilements stables) | ★★★☆☆ Rapier WASM (bon mais plus délicat à stabiliser) |
| **Distribution / Portfolio** | Exécutable PC Windows (~Go) ou vidéo/Pixel Streaming | ★★★★★ Simple lien web jouable sans installation |
| **MCP disponible** | `unreal-mcp` (placement allées, lighting Lumen, Blueprints, debug) | Code TypeScript direct |

> **Approche gagnante** : construire et rigguer les **3 chariots + assets clés dans Blender 5.3** d’abord — ils sont ensuite exportables en **`.fbx` / `.glb` pour Unreal Engine 5 ET pour le Web** sans perdre un seul jour de travail !

---

## 3. Méthode de collecte en amont (avant de modéliser)

Pour chaque engin (**Cat. 1A**, **Cat. 5**, **Cat. 3**), constituer un vrai dossier de référence dans `docs/reference/collecte/<cat>/` :
1. **Photos réelles multi-angles** (profil gauche/droit, face, arrière, 3/4, gros plan poste de conduite/volant/écran, gros plan mât/chaînes/vérins, gros plan galets/fourches).
2. **Fiche technique VDI 2198 officielle** (déjà compilée dans [DOSSIER-CHARIOTS-BLENDER.md](file:///e:/Dev/Projects/active/caces-simulator/docs/DOSSIER-CHARIOTS-BLENDER.md)).
3. **Fichier 3D source** : soit un `.STEP`/`.GLB` CAO de référence (GrabCAD / BIMobject / Sketchfab) soit un export Image-to-3D (Rodin / Meshy) prêt à être nettoyé et riggé dans Blender 5.3.

---

## 4. Benchmark détaillé des serveurs MCP (2025–2026)

### 4.1 Blender 5.3 — `mcp-for-blender` (ex-`ahujasid/blender-mcp`)
- **Compatibilité** : Blender 3.0 → **Blender 5.x** (compatible avec notre Blender 5.3.1 local).
- **Architecture** : Add-on Blender (socket local port `9876`) + serveur Python via `uvx mcp-for-blender setup --yes`.
- **Outils intégrés** : exécution Python, inspection de scène, **Poly Haven** (textures PBR 4K + HDRI), **Sketchfab**, **Hyper3D Rodin**, **Hunyuan3D**, et capture viewport en boucle pour contrôle visuel.

### 4.2 Unreal Engine 5 — Comparatif des serveurs MCP
| Serveur MCP | Mécanisme | Compilation C++ | Versions UE | Cas d’usage idéal |
|---|---|---|---|---|
| **Epic Official `Unreal MCP`** | Serveur HTTP natif dans l’éditeur | **Aucune** | **UE 5.8 / 5.9+** | Solution officielle clé en main (matériaux, Sequencer, MetaSounds, tests) |
| **`runreal/unreal-mcp`** | Python Editor Script Plugin + `npx` | **Aucune** | **UE 5.4+** | Mise en place en 3 min sans Visual Studio, placement/layout/Python API |
| **`flopperam/unreal-engine-mcp`** | Plugin local ou backend Aura/FlopAI | Oui (en local) | **UE 5.3 / 5.5+** | Systèmes avancés (Blueprints complexes, PCG, Niagara, AI) |
| **`chongdashu/unreal-mcp`** | Plugin C++ TCP + script Python | Oui | UE 5.x | Pionnier communautaire (base simple) |

---

## 5. Architecture physique pro d’un chariot élévateur sous Unreal Engine 5

Retour d’expérience des vrais simulateurs industriels UE5 :
1. **Conduite (`Chaos Vehicle`)** :
   - Roues avant (`BP_FrontWheel`) : motrices + frein, `Max Steer Angle = 0°`.
   - Roues arrière (`BP_RearWheel`) : directrices **75° à 80°** (rayon de braquage serré), non motrices.
   - **Center of Mass Offset** abaissé en Z dans le `ChaosWheeledVehicleMovementComponent` pour éviter les renversements parasites.
2. **Mât & Fourches (`Skeletal Mesh` + `Anim Blueprint`)** :
   - Rig squelettique propre fait dans Blender 5.3 : `Root` → `ReachCarriage` (Cat. 5) → `Mast_Stage1` → `Mast_Stage2` → `Carriage` → `Forks` + `ForksSocket`.
   - Animation pilotée par **`Transform (Modify) Bone`** dans l’`AnimGraph` (`LiftHeight`, `ReachOffset`, `TiltAngle`) — 100 % fluide, zéro vibration physique.
3. **Prise de palettes (zéro jitter / zéro explosion)** :
   - *Box Collision* au-dessus des fourches : à la levée, `Set Simulate Physics = False` + `AttachComponentToComponent` sur `ForksSocket` (avec `Weld = True`).
   - À la dépose : `DetachFromComponent (Keep World)` + `Set Simulate Physics = True`.

---

## 6. Sources concrètes d’assets photoréalistes (Entrepôt + Chariots)

- **Entrepôt, sols, racks, cartons (Fab.com / UE5)** :
  - **Quixel Megascans sur Fab** (gratuit) : bétons lissés, joints, traces de pneus, aciers peints/usés, bois, cartons.
  - **Factory Environment Collection** (gratuit Epic) : meshes industriels et props mécaniques réutilisables.
  - Packs **Warehouse Environment / Warehouse Storage** (Lumen & Nanite Ready, racks modulaires, palettes).
- **Chariots haute fidélité (CAO & 3D)** :
  - **GrabCAD** & **BIMobject** : fichiers CAO `.STEP` exacts (Reach Truck, Order Picker, Counterbalance) → import Blender 5.3 → suppression logos → retopo/décimation propre → **rigging en Skeletal Mesh** exportable en `.fbx` (UE5) et `.glb` (Web).
  - **Hyper3D Rodin Gen-2.5 / Meshy** : génération sur-mesure en mode *Quads / Smart Mesh* pour les équipements spécifiques (filmeuse rotative, terminal Zebra, etc.).

---

## 7. Plan d’action dès que le téléchargement d’Unreal Engine 5 est terminé
1. **Vérifier la version d’UE5 installée** (5.8+ → plugin officiel Epic `Unreal MCP` ; 5.4–5.7 → `runreal/unreal-mcp`).
2. **Installer `mcp-for-blender`** sur Blender 5.3.1 pour préparer/rigguer les 3 chariots en *Skeletal Mesh* depuis de vrais maillages (GrabCAD/Sketchfab ou Rodin/Meshy).
3. **Réutiliser toute notre architecture métier déjà prête** ([CHAINE-LOGISTIQUE-TERRAIN.md](file:///e:/Dev/Projects/active/caces-simulator/docs/CHAINE-LOGISTIQUE-TERRAIN.md), [DOSSIER-CHARIOTS-BLENDER.md](file:///e:/Dev/Projects/active/caces-simulator/docs/DOSSIER-CHARIOTS-BLENDER.md), catalogue produits, adressage, flux 3PL 5 étapes, OTIF/*cut-off*) !
