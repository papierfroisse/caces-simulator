# Prompt de lancement — Phase 0

> À coller dans Claude Code, dans le dossier `caces-simulator`, une fois les dépendances installées (voir `docs/SETUP.md`).

---

Lis d'abord `CLAUDE.md` et `docs/BRIEF.md` en entier, puis travaille en suivant la méthode (explorer → planifier → coder → vérifier).

Fais **uniquement la Phase 0** du brief, rien de plus :

1. Mets en place la structure de dossiers décrite au §3 du brief (`src/game/...`, `src/ui/`, `src/store/`, etc.).
2. Crée une scène **React Three Fiber** avec :
   - un **sol** (grande surface) et un éclairage simple (ambiant + directionnel avec ombre),
   - la **physique Rapier** (`<Physics>`), gravité par défaut,
   - un **« chariot » = une boîte** (RigidBody dynamique) conduisible au **clavier** : `Z/S` avant-arrière, `Q/D` direction, flèches aussi acceptées. Accélération, freinage, marche arrière.
   - une **caméra de suivi** à la 3ᵉ personne derrière la boîte.
3. Un **HUD minimal** React qui affiche la **vitesse**.
4. Un panneau **`leva`** activable pour régler en direct : vitesse max, accélération, et un toggle « debug physique » (afficher les colliders).
5. État global avec **zustand** (au minimum : vitesse courante, réglages).

Contraintes :
- Sépare rendu et simulation (la physique possède la position, le rendu suit).
- Vise ~60 fps. Pas de dépendance hors de celles déjà installées.
- Commentaires et noms en anglais.

**Critère de fin de Phase 0** : je lance `npm run dev`, j'ouvre le navigateur, et je conduis la boîte dans l'entrepôt vide de façon fluide (~60 fps). Donne-moi **comment vérifier à l'écran** et une **capture** (ou décris précisément ce que je dois voir).

Quand la Phase 0 est jouable et vérifiée : **arrête-toi, fais le point, et propose le plan de la Phase 1** (le vrai chariot cat. 3 avec mât et fourches). Ne commence pas la Phase 1 sans mon accord. Ne pousse rien sur GitHub.
