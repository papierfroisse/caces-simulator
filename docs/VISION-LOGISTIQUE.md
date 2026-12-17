# Vision élargie — Simulateur de logistique / préparation de commandes

Le projet évolue : plus seulement un sim de conduite CACES, mais un **simulateur d'entrepôt** avec rôles, flux logistiques, picking et un petit ERP/WMS. Le CACES (conduite + règles) reste un **mode** à l'intérieur.

## 1. Les deux métiers (réels, à modéliser)

**Approvisionneur / cariste réassort**
- Va chercher une **palette en stock haut** (réserve, en palettier) et l'**amène à l'emplacement de picking au sol** pour que les préparateurs se servent, en assurant la **traçabilité** (scan).
- Engin : chariot à mât (cat. 5 / réassort), lève haut, allées.

**Préparateur de commandes (le rôle du joueur, comme dans la vidéo SNR)**
- Reçoit un **ordre de préparation** (liste de picking) depuis le **WMS**, affiché sur un **terminal embarqué** ou un **scanner à main (type Zebra)** ou en **voice-picking** : chaque ligne = une **adresse d'emplacement**, une **référence**, une **quantité**.
- Suit un **trajet de picking optimisé** (adressage pensé pour éviter les marches arrière ; articles lourds en premier).
- **Prélève à l'unité / au carton** depuis les **palettes au sol**, dépose dans son **support** (carton/bac sur sa palette). Engin : **préparateur de commandes** à conducteur porté, **fourches à l'arrière** (cat. 1).
- **Descend de l'engin** pour prendre les produits, **scanne** le code-barres (mise à jour du stock), puis **sécurise** (filmage) et achemine vers l'expédition.
- **Erreurs** qui comptent : mauvaise **référence**, mauvaise **quantité**, mauvais **état** (abîmé/périmé).

> Flux clé à reproduire : **réserve (haut) → réassort → emplacement picking (sol) → préparateur → colis → expédition.**

**Logique de hauteur d'un rack (important) :**
- **Niveau 0 (sol) + niveau 1** = **zone de picking** : le préparateur prélève à l'unité ; son chariot **lève légèrement jusqu'au niveau 1**.
- **Niveaux 2 et au-dessus** = **réserve / stock**. Quand le picking (niv. 0-1) se vide, l'**approvisionneur descend** une palette de la réserve vers l'emplacement picking (réappro).
- Voir le plan : `docs/reference/plan-entrepot.png` (vue de dessus + coupe de rack).

## 2. Boucle de jeu (cœur)
1. Un **ordre** tombe : « 6 cartons de la réf. X + 3 de la réf. Y ».
2. Le **terminal/Zebra** affiche ligne par ligne : adresse, référence, quantité.
3. Le joueur **conduit** le préparateur dans les bonnes allées (trajet optimisé conseillé).
4. Il **descend**, prélève la **bonne quantité** de la **bonne référence** dans la palette au sol, **scanne**, pose dans le carton de la commande.
5. **Contrôle + score** : exactitude (réf/quantité/état), temps, respect des règles de sécurité (le volet CACES : fourches basses, klaxon, etc.).
6. Dépose la commande en zone **expédition**.
Variante : jouer l'**approvisionneur** (descendre les palettes de la réserve vers le picking) → alimente la boucle.

## 3. Véhicules (plusieurs, déblocables)
- **Cat. 1** — préparateur de commandes à conducteur porté (fourches arrière) : picking au sol.
- **Cat. 3** — chariot frontal : prise/dépose de palettes.
- **Cat. 5** — mât rétractable : réassort en hauteur, allées étroites.
Chacun avec sa conduite et ses usages → relie au mode CACES.

## 4. Données / ERP léger (WMS)
S'inspirer des modèles de **Comptoir / party_erp** (produits, variantes, stock, emplacements) :
- **Produits / références** (le « vrai » catalogue carton) : code, libellé, code-barres, unité par carton.
- **Emplacements** : adresses **picking** (au sol) + **réserve** (haut), chacune liée à une référence et une quantité.
- **Stock** par emplacement (décrémenté au scan de picking, réalimenté par le réassort).
- **Ordres de préparation** : lignes (réf, quantité, adresse), état, trajet.
Au début : en **données locales** (JSON / store zustand). Plus tard : branchable sur un vrai backend (réutiliser l'ERP).

## 5. Rendu — objectif réaliste (à lire avant de viser le « photoréalisme »)
- On est en **temps réel dans le navigateur** (Three.js/R3F). On peut faire **très largement mieux** que le look « Nintendo » actuel, mais **pas** un rendu de **vidéo pré-calculée** ni de **cinématique Unreal**, ni une **vidéo générée par IA** (ce sont d'autres médiums, non interactifs).
- Cible atteignable : **vrais modèles `.glb`** (chariots, racks, palettes, cartons), **matériaux PBR**, **éclairage HDRI + ombres douces**, **reflets de sol** (SSR léger ou plan réfléchissant), **post-process léger** (bloom, SSAO, un peu de DoF). → look « jeu web/console propre et crédible », pas cartoon.
- **Sources d'assets** : modèles libres (Sketchfab CC0, Poly Pizza, Quaternius, Kenney), ou génération (Meshy, ou Blender via le MCP). Jamais de marque réelle.
- Ordre : d'abord la **structure correcte** de l'entrepôt (Phase 2), le beau rendu ensuite (Phase 6) — mais on peut avancer l'intégration de vrais modèles dès qu'on a la structure.

## 6. Physique — corriger « tout tombe » (blocage actuel)
Rapier fait tout s'effondrer parce que trop de corps dynamiques empilés. Correctifs :
- **Racks et palettes stockées = corps STATIQUES (fixed)**, pas dynamiques. Le décor ne se simule pas.
- **Seule la palette/charge manipulée** devient dynamique **ou mieux kinématique** : quand on la prend, on l'**attache aux fourches** (kinematic/parented), on ne la laisse pas « tomber » physiquement.
- Activer le **sleeping** des corps au repos ; augmenter les **itérations du solveur** ; régler **friction/amortissement** ; **espacer légèrement** les objets au spawn (pas d'interpénétration).
- **Ne pas** simuler des centaines de cartons libres : le stock stocké est **décoratif/statique** (meshes instanciés) ; seuls les objets en interaction active ont une physique.
- **Instancier** racks, montants, palettes, cartons (perf + stabilité).

## 7. À venir
- Nicolas envoie un **croquis** de l'entrepôt voulu (vrai entrepôt de prépa, pas le rendu actuel) → affiner `docs/REFERENCE-ENTREPOT.md`.
- Nicolas guide le réalisme métier (il a bossé dans plusieurs entrepôts).
