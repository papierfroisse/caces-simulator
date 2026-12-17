# CACES Simulator — CLAUDE.md

Simulateur de conduite **CACES R489** (cat. 1A / 3 / 5) en 3D web, codé avec l'IA.
Double but : **outil de révision** (pour le test des 21/24/28 déc.) + **pièce de portfolio** (démo 3D jouable dans le navigateur, partageable par lien).

> Hérite des règles de `E:\Dev\Projects\CLAUDE.md` (français, écrit, pas d'install pour tout le PC, écrire sur E:, GitHub `papierfroisse` privé par défaut, Nicolas tape ses mots de passe/validations). Ce fichier ajoute le propre au projet.

## Brief
Le cahier des charges complet (vision, stack, phases, contenu CACES, méthode) est dans **`docs/BRIEF.md`**. **Le lire en entier avant de coder.**

## Stack (imposé)
Vite + React 19 + TypeScript strict · `three` + `@react-three/fiber` + `@react-three/drei` · physique `@react-three/rapier` (Rapier WASM) · contrôleur véhicule basé sur `ecctrl` · état `zustand` · debug `leva` · tests `vitest`.
⚠️ Versions croisées : Rapier v2 ⇄ R3F v9 / React 19 — vérifier à l'install.

## Méthode
- **Explorer → planifier → coder → vérifier → committer.** Plan d'abord pour toute tâche de plus d'un fichier.
- Avancer **phase par phase** (voir `docs/BRIEF.md` §4). On ne passe à la phase suivante que quand la précédente est **jouable et vérifiée** (preuve : capture d'écran du jeu, test lancé, ~60 fps).
- **Ne pas vibe-coder à l'aveugle** : garder l'architecture du brief, relire la physique véhicule et le scoring.
- Toute mécanique importante (prise de charge, détection de faute) a un **test Vitest** sur sa logique pure.
- Code / noms / commits en **anglais** (`type: description`, sans emoji). Communication en **français**.

## Agents à utiliser (propres au projet, dans `.claude/agents/`)
- **architecte-jeu** : plan technique d'une phase avant de coder.
- **expert-caces** : valide le contenu métier (gestes, barème, fautes éliminatoires, QCM) avant de coder le scoring ou un exercice.
- **developpeur-3d** : implémente le code R3F / Rapier d'une phase à partir du plan.
- **da-3d** : critique visuelle après une passe graphique.
- **testeur-jeu** : écrit/lance les tests, vérifie la preuve de fin de phase.

## Git & hébergement
- Dépôt git séparé (`git init`), GitHub `papierfroisse`, **privé**. Ne pas pousser sans l'accord de Nicolas.
- Une branche par tâche (`feat/...`, `fix/...`), commits courts en français. Jamais de `push --force`, jamais committer `.env` ni une clé.
- Déploiement : build statique → VPS / Coolify (lien partageable). Pas de backend au départ.

## Interdits
- Aucune donnée ni info perso de Nicolas (adresse, téléphone, e-mail perso, SIRET) dans le code, un commit ou le dépôt.
- Aucune marque réelle de chariot (Fenwick, Toyota…) ni logo tiers : modèles **génériques**.
- Pas de dépendance nouvelle hors de celles du brief sans accord. Rien chargé depuis un site tiers à l'exécution.
- Prévenir Nicolas avant tout **gros téléchargement** (`npm install` = plusieurs centaines de Mo ; connexion fibre mais on prévient).
