# Projet : CACES Simulator — Simulateur de conduite CACES R489 (web 3D)

> Brief de lancement à fournir à Claude Code (Opus) au démarrage du projet.
> Objectif double : **outil de révision CACES R489** (cat. 1A / 3 / 5) + **pièce de portfolio** (démo 3D stylée, jouable dans le navigateur, partageable par simple lien).

---

## 1. Vision

Un simulateur 3D **jouable dans le navigateur, sans installation**, qui entraîne à la conduite d'un chariot élévateur et aux gestes/règles évalués au CACES R489 :
- prise de poste (vérifications), circulation, prise et dépose de palettes au sol et en palettier, gerbage/dégerbage, marche arrière, intersections.
- Un mode **QCM théorie** à part (révision des connaissances réglementaires).
- Un **retour type examinateur** : fautes éliminatoires, points, chrono.

Priorité : que ça **marche et soit fun d'abord**, puis monter en qualité graphique. Pas de « graphisme de ouf » tant que la boucle de jeu n'est pas solide.

---

## 2. Stack technique (imposé)

- **Build** : Vite + React 19 + TypeScript (strict).
- **3D** : `three` + `@react-three/fiber` (R3F) + `@react-three/drei`.
- **Physique** : `@react-three/rapier` (Rapier WASM). Attention aux versions : Rapier v2 ⇄ R3F v9 / React 19.
- **Contrôleur véhicule** : partir de **`ecctrl`** (contrôleurs véhicule R3F/Rapier) comme base, quitte à écrire un contrôleur chariot sur mesure ensuite.
- **État global** : Zustand (léger, simple).
- **UI/HUD** : React classique + `leva` pour les réglages en dev (debug physique, caméra).
- **Audio** : howler.js (ou l'audio natif Web Audio).
- **Lint/format** : ESLint + Prettier. Tests logique : Vitest.
- **Déploiement** : build statique → hébergé sur le VPS / Coolify (lien partageable). Pas de backend au départ.

Contraintes :
- 60 fps visé sur un PC correct. Budgets : géométrie low-poly, instancing pour les racks/palettes, lumières limitées + shadow maps raisonnables.
- Tout dans un seul dépôt. Pas de moteur lourd (ni Unity ni Unreal) : on reste web, léger, versionnable.

---

## 3. Architecture cible

```
caces-simulator/
  src/
    main.tsx
    App.tsx
    game/
      engine/          # boucle, horloge, états de jeu (menu, exercice, résultat)
      vehicle/         # contrôleur chariot : conduite, direction, fourches (lever/descendre/incliner)
      world/           # entrepôt, sol, racks (palettiers), palettes, zones de dépose
      camera/          # caméra de suivi 3e personne + vue cabine (toggle)
      input/           # mapping clavier/manette (KeyboardControls)
      scoring/         # règles CACES : fautes, barème, chrono, fautes éliminatoires
      exercises/       # définitions des exercices (objectifs, zones, critères de réussite)
    ui/                # HUD (vitesse, hauteur fourches, consignes), menus, écran résultat
    theory/            # mode QCM (banque de questions R489)
    assets/            # modèles .glb, textures, sons
    store/             # Zustand (état jeu, score, réglages)
  public/
  CLAUDE.md            # conventions projet (voir §7)
```

Principes :
- **Séparer rendu et simulation** : la physique possède la vérité (position/rotation du chariot), le rendu suit.
- Données **pilotées par la donnée** : un exercice = un objet de config (zones, cibles, critères), pas du code en dur par exercice.
- Chaque système testable isolément.

---

## 4. Découpage en phases (ne pas tout faire d'un coup)

### Phase 0 — Socle (jouable le plus vite possible)
- Scène R3F + Rapier qui tourne, sol, lumière, caméra de suivi.
- Un **bloc chariot** (boîte) qui roule avec la physique Rapier : accélération, freinage, direction, marche arrière.
- HUD minimal (vitesse). Debug `leva` activable.
- **Critère de fin de phase** : on conduit une caisse dans un entrepôt vide à 60 fps.

### Phase 1 — Le chariot (cat. 3, frontal)
- Modèle chariot élévateur frontal low-poly (mât + 2 fourches).
- Mécanique **fourches** : lever / descendre (axe vertical), inclinaison avant/arrière du mât.
- Prise d'une palette au sol : détection (capteur Rapier) quand les fourches sont engagées + levée → la palette devient solidaire des fourches ; dépose = relâche.
- HUD : hauteur des fourches, charge prise/non prise.
- **Critère** : prendre une palette au sol et la poser 5 m plus loin.

### Phase 2 — L'entrepôt et le palettier
- Entrepôt : allées, racks (palettiers) multi-niveaux (instancing), zones de dépose marquées au sol, panneaux.
- Dépose/prise **en hauteur dans un palettier** (niveau 1, 2…).
- Collisions : charge qui tombe si mal prise, rack qu'on ne doit pas percuter.
- **Critère** : gerber une palette au niveau 2 d'un rack sans faute de collision.

### Phase 3 — Évaluation CACES (le cœur « métier »)
- Système de **scoring type examinateur** (voir §5) : fautes, barème, fautes éliminatoires, chrono.
- 3–4 **exercices** scénarisés inspirés du test R489 :
  1. **Prise de poste** : check-list (ceinture, klaxon, frein, état visuel) avant de démarrer.
  2. **Circulation** : parcours avec intersections (klaxon obligatoire), fourches basses en déplacement, marche arrière, slalom entre plots.
  3. **Prise/dépose au sol** et **en palettier**.
  4. **Gerbage/dégerbage** à plusieurs niveaux.
- Écran de résultat : réussi / échec, détail des fautes, temps.
- **Critère** : un exercice complet jouable avec note finale cohérente.

### Phase 4 — Les autres catégories
- **Cat. 1A** : transpalette à conducteur porté / préparation de commandes au sol.
- **Cat. 5** : chariot à mât rétractable, allées étroites, levée haute en palettier.
- Sélecteur de catégorie au menu.

### Phase 5 — Mode théorie (QCM)
- Banque de questions R489 (réglementation, panneaux, règles de sécurité, plaque de charge, stabilité).
- QCM chronométré, score, correction expliquée.

### Phase 6 — Polish graphique & feedback
- Matériaux PBR, éclairage d'entrepôt (néons), ombres douces, SSAO léger.
- Sons (moteur, klaxon, bips de marche arrière, impacts).
- Petites animations (fumée, poussière), post-processing léger (`@react-three/postprocessing`).
- Menu, écran titre, musique.

> Règle : **on ne passe à la phase N+1 que quand la phase N est jouable et testée.**

---

## 5. Contenu CACES R489 à intégrer (le métier, pour que ce ne soit pas « creux »)

Catégories visées : **1A** (transpalette/préparateur de commandes à conducteur porté), **3** (chariot élévateur frontal ≤ 6 t), **5** (chariot à mât rétractable).

Gestes et règles à modéliser dans le scoring :
- Mettre la **ceinture**, régler le siège, klaxon de mise en route.
- **Fourches basses** en circulation (≈ 15 cm du sol), mât légèrement incliné arrière.
- **Klaxon aux intersections** et en marche arrière ; regarder derrière en reculant.
- **Vitesse adaptée**, pas de virage avec charge haute (risque de renversement).
- **Prise de charge** : fourches bien engagées et centrées, prise à fond, légère inclinaison arrière avant de lever.
- **Dépose en palettier** : niveau visé, dépose douce, retrait sans accrocher.
- Respect des **zones piétons**, pas de charge au-dessus d'une personne.
- **Fin de poste** : chariot rangé, fourches au sol, frein de parking, contact coupé.

Fautes **éliminatoires** typiques à coder (échec immédiat) : renverser la charge, percuter un rack/piéton, rouler fourches hautes, oublier la ceinture, survitesse dangereuse.

Mode théorie (thèmes QCM) : rôle du CACES vs autorisation de conduite, catégories R489, plaque de charge et abaque, stabilité (triangle de sustentation), panneaux et pictogrammes, EPI, vérifications de prise de poste, règles de circulation.

> Ces éléments viennent du référentiel R489 : les utiliser comme **critères de jeu**, pas comme texte figé.

---

## 6. Direction artistique

- Départ : **low-poly stylisé propre** (lisible, performant), pas de photoréalisme au début.
- Palette entrepôt : béton, racks orange/bleu, palettes bois, marquages au sol jaunes.
- Chariot reconnaissable (type Fenwick/Toyota générique, **sans marque réelle**).
- Caméra : 3e personne derrière le chariot + **vue cabine** basculable (immersion).
- Monter vers du PBR + éclairage soigné seulement en Phase 6.
- Modèles 3D : commencer par des primitives assemblées ; si besoin de `.glb`, prévoir un pipeline simple (modèles libres de droits ou générés), jamais de contenu sous licence.

---

## 7. Méthode de travail avec Claude Code (à mettre dans CLAUDE.md)

- **Communication en français**, code / noms / commits en anglais (`type: description`, sans emoji).
- Avancer **phase par phase** ; à chaque phase : implémenter → lancer → vérifier à l'écran → corriger, avant de continuer.
- **Ne pas tout vibe-coder à l'aveugle** : garder l'archi du §3, relire les systèmes sensibles (physique véhicule, scoring).
- Toute mécanique de jeu importante (prise de charge, détection de faute) a un **petit test** (Vitest) sur sa logique pure.
- Commits atomiques à chaque étape qui marche. Brancher sur `main` propre.
- Préférer les **exemples officiels** (`@react-three/rapier`, `ecctrl`, `drei`) plutôt que réinventer.
- Perf : surveiller le nombre de draw calls, utiliser l'instancing pour racks/palettes, limiter les lumières dynamiques.
- Gérer les versions croisées three / R3F / Rapier dès l'install (incompatibilités fréquentes).

---

## 8. Première instruction à donner à Claude Code

> « Lis ce brief. Initialise le projet **caces-simulator** : Vite + React + TypeScript, installe three, @react-three/fiber, @react-three/drei, @react-three/rapier, ecctrl, zustand, leva. Mets en place la structure du §3 et **réalise uniquement la Phase 0** : une scène R3F avec sol, lumière, physique Rapier, une caméra de suivi, et un bloc "chariot" conduisible au clavier (ZQSD + flèches), HUD vitesse, debug leva. Lance le projet, vérifie que ça tourne à ~60 fps, puis arrête-toi et fais le point avant la Phase 1. »

---

### Rappel réalité
L'IA est excellente pour échafauder du R3F et des mécaniques, mais **la physique de véhicule dans Rapier est capricieuse** (direction, adhérence, centre de gravité d'un chariot chargé) : prévois de l'itération sur la Phase 1. Vise d'abord le **fun et la lisibilité**, le photoréalisme vient en dernier.
