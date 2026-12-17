# Chaîne Logistique d’Entrepôt (3PL) — Référentiel Terrain & Conception Simulateur

> Document de référence métier inspiré du fonctionnement réel des grands groupes de logistique contractuelle (3PL) opérant en France (distribution, industrie, e-commerce, santé).
> **Règle projet** : aucune marque, enseigne ou logo réel dans le jeu — ce document capture les **vrais processus, normes, métiers, aléas et KPI du terrain** pour concevoir un simulateur crédible et profond.

---

## 1. Architecture réelle d’un site 3PL

Un entrepôt 3PL (prestataire logistique multi-clients ou dédié en implant industriel) fonctionne comme une **usine à flux** orchestrée par deux systèmes :
- **WMS** (*Warehouse Management System*) : dirige en temps réel chaque mouvement physique (emplacements, stocks, lots, tâches radiofréquence).
- **YMS / TMS** (*Yard / Transport Management System*) : gère la cour camions, les créneaux de quai et les heures limites de départ (*cut-off*).

### Découpage physique type (cohérent avec notre hall 152 m × 82 m)
1. **Cour & Quais (Sud)** : quais réception / expédition avec niveleurs, sas d’étanchéité, feux de quai (rouge/vert) et cales de roues.
2. **Zones tampon de quai (*staging*)** : couloirs peints au sol devant chaque porte pour déposer/contrôler avant mise en stock ou avant chargement.
3. **Zone de stockage (20 allées)** :
   - **Picking (Niveaux 0 et 1)** : prélèvement au carton / à l’unité.
   - **Réserve / Masse (Niveaux 2 à 4+)** : stockage palettes complètes pour alimenter le picking.
   - **Zonage ABC** : produits à forte rotation (**Classe A**) près des têtes d’allées et des quais ; rotation moyenne (**B**) au milieu ; faible rotation (**C**) au fond.
4. **Zones Process & Valeur Ajoutée (Nord)** :
   - **Départ Prépa** : palettes vides, bacs, consommables.
   - **Contrôle Qualité / Quantité & Quarantaine** : vérification pondérale/scan, isolement des litiges/avaries.
   - **Emballage / Co-packing / Filmeuse** : filmage étirable, cerclage, kitting.
   - **Étiquetage** : édition SSCC (GS1-128) et étiquettes transporteurs.
   - **Expédition** : travées de consolidation par transporteur / tournée avant mise à quai.

---

## 2. Les 8 macro-processus terrain (bout en bout)

```mermaid
flowchart LR
  P1["1. RDV & Quai (YMS)"] --> P2["2. Réception & Contrôle"]
  P2 -->|"Flux normal"| P3["3. Mise en stock (Putaway)"]
  P2 -->|"Flux tendu"| CD["Cross-Docking"]
  P3 --> P4["4. Réserve & Réassort"]
  P4 --> P5["5. Picking par vagues"]
  P5 --> P6["6. Contrôle, Filmage & SSCC"]
  P6 --> P7["7. Consolidation & Chargement"]
  CD --> P7
  P7 -.->|"Retours"| REV["8. Reverse & Inventaire tournant"]
  REV -.-> P3
```

### P1 — Arrivée camion & Mise à quai (YMS)
- Le client/fournisseur envoie un **ASN** (*Advanced Shipping Notice* / avis d’expédition EDI) avant l’arrivée.
- Le chauffeur se présente au poste de garde → affectation d’un quai disponible.
- **Sécurité quai obligatoire** : camion calé, moteur coupé, clés consignées, feu extérieur rouge / intérieur vert avant toute entrée d’engin dans la remorque.

### P2 — Déchargement & Réception (*Inbound*)
- **Dépotage** de la semi-remorque au transpalette électrique (Cat. 1A) ou frontal (Cat. 3).
- **Contrôle quantitatif** : nombre de palettes/colis reçu vs Bon de Livraison (BL) / ASN.
- **Contrôle qualitatif** :
  - État des palettes (bois cassé → **repalettisation** obligatoire avant mise en rack !).
  - État des cartons (écrasés, mouillés, film déchiré).
  - Vérification des **numéros de lot** et **DLC/DLUO** (dates limites).
- **Gestion d’écart** : toute marchandise abîmée ou non conforme passe en statut **Quarantaine / Litige** (photo, réserve sur le BL, déplacement en zone bloquée).
- **Identification GS1 / SSCC** : chaque palette conforme reçoit une étiquette **SSCC** (*Serial Shipping Container Code*, code-barres 18 chiffres unique) qui suit l’unité logistique jusqu’au client final.

### P3 — Mise en stock (*Putaway*)
- Le cariste scanne le SSCC de la palette → le WMS calcule l’emplacement optimal selon :
  - **Classe ABC** (proximité des flux),
  - **Poids / gabarit** (palettes lourdes en bas ou travées renforcées),
  - **Règle de rotation** : **FIFO** (premier entré, premier sorti) ou **FEFO** (*First Expired, First Out* — DLC la plus courte en premier, impératif en agro/médical/cosmétique),
  - **Compatibilité** (produits lourds, fragiles, haute valeur, température).
- **Double validation RF** : l’opérateur pose la palette, puis **scanne le code-barres de l’adresse** (ou saisit la **clé de contrôle à 2 chiffres** imprimée sur la lisse) pour prouver qu’il est bien devant le bon emplacement.

### P4 — Stockage & Réapprovisionnement (*Replenishment*)
- Un emplacement picking (niv. 0–1) a une capacité limitée (souvent 1 palette).
- **Deux déclencheurs réels** :
  1. **Réappro préventif (mini/maxi)** : avant une vague de préparation, le WMS génère des ordres pour descendre des palettes de la réserve (niv. 2–4) vers les pickings sous seuil.
  2. **Réappro dynamique (d’urgence)** : un préparateur arrive devant un picking vide → il signale une rupture → priorité absolue envoyée au cariste Cat. 5.
- **Règle de sécurité en allée** : pas de coactivité dans la même allée (un préparateur à pied ne reste pas sous un cariste qui gerbe à 6 m).

### P5 — Préparation de commandes (*Picking*)
C’est le poste le plus critique en coûts et en qualité (~50–60 % des heures d’un entrepôt).
- **Lancement par vagues (*Wave Picking*)** : l’exploitant libère des vagues en fonction des **heures de *cut-off* transporteurs** (ex. 14h00 messagerie express, 16h30 affrètement palettes).
- **Méthodes terrain** :
  - **Pick & Pack (commande directe)** : le préparateur monte sa palette client au fil de l’allée (standard en distribution B2B / palettes hétérogènes).
  - **Ramasse globale + Éclatement (*Batch Picking*)** : prélèvement groupé pour plusieurs commandes, puis ventilation en zone d’éclatement (*Put-to-Light*).
- **Règles de montage palette (savoir-faire terrain)** :
  - **Lourd et solide en bas**, léger et fragile en haut (un carton de visserie posé sur des flacons de verre = casse garantie !).
  - **Chemin de picking optimisé** : parcours en S (serpentin) dans les allées pour ne jamais faire demi-tour, lourd d’abord.
  - **Contrôle à chaque ligne** : scan emplacement (ou clé de contrôle) + scan produit + confirmation quantité.

### P6 — Contrôle, Conditionnement & Étiquetage (*Packing / Co-packing*)
- **Contrôle avant expédition** : vérification par scan ou pesée (contrôle pondéral : si le poids réel s’écarte du poids théorique WMS → alerte erreur de référence ou de quantité).
- **Filmage & sécurisation** : passage en filmeuse (ou filmage manuel) + pose de cornières si fragile. Une palette mal filmée s’effondre dans la remorque !
- **Étiquetage final** : étiquette **SSCC expédition** + étiquette **transporteur** (destination, code tournée, nombre de supports `1/3`, `2/3`, `3/3`).
- **Co-packing / Kitting** (très présent chez les prestataires industriels) : assemblage de kits ou lots promotionnels à façon sur table dédiée.

### P7 — Consolidation & Chargement (*Outbound*)
- Les palettes filmées et étiquetées sont rangées dans la **travée d’expédition** correspondant au transporteur et au créneau.
- **Plan de chargement** :
  - Chargement en **ordre inverse des livraisons** (le premier client livré est chargé en dernier, au cul du camion).
  - **Équilibrage des charges** sur les essieux et calage des palettes.
  - Scan de chaque SSCC à l’entrée de la remorque → clôture automatique de la tournée et édition du BL / e-CMR.
- **Respect du *cut-off*** : un camion parti en retard ou sans une palette de sa vague dégrade immédiatement l’indicateur client (**OTIF**).

### P8 — Flux transverses (la réalité qui fait la différence)
- **Cross-docking** : palettes déjà dédiées à un client qui traversent directement du quai réception au quai expédition sans jamais monter en rack.
- **Inventaire tournant (*Cycle Counting*)** : chaque jour, le WMS demande de compter quelques emplacements (classe A très souvent, C plus rarement) ou toute adresse ayant eu une anomalie, pour corriger les écarts informatiques sans fermer l’entrepôt.
- **Reverse Logistics (Retours)** : réception de colis/palettes retournés → contrôle qualité → remise en stock disponible, reconditionnement, ou mise au rebut.
- **Aléas terrain & HSE** : palette cassée à repalettiser, référence manquante en picking (rupture), erreur de code-barres, choc rack (balisage obligatoire), batterie à 20 % (retour salle de charge).

---

## 3. Métiers, rôles & engins associés

| Poste terrain | Missions principales | Engin(s) R489 |
|---|---|---|
| **Réceptionnaire / Agent de quai** | Déchargement, contrôle BL/qualité, quarantaine, étiquetage SSCC, chargement expédition | Frontal **Cat. 3** / Transpalette porté **Cat. 1A** |
| **Cariste Réappro / Stockage** | Mise en stock (*putaway*) en hauteur, descente de réserve vers picking (niv. 2–4), compactage | Mât rétractable **Cat. 5** (allées étroites, jusqu’à 6–10 m) |
| **Préparateur de commandes** | Tournées de picking au carton/colis (niv. 0–1), scan RF/vocal, montage palette, dépose en contrôle/filmage | Préparateur **Cat. 1A** (sol) / **Cat. 6** (2e niveau) |
| **Agent Contrôle / Emballage** | Contrôle pondéral/scan, filmage, étiquetage SSCC, co-packing, traitement retours (*reverse*) | Poste fixe / transpalette manuel |
| **Exploitant / Chef de quai (WMS)** | Lancement des vagues, affectation des quais, suivi des *cut-off*, gestion des priorités et écarts stock | Tableau de bord WMS / YMS |

---

## 4. Les vrais KPI d’un entrepôt 3PL (système de score du simulateur)

Plutôt qu’un simple score arbitraire, le simulateur peut évaluer le joueur sur les **4 vrais indicateurs** suivis dans tous les entrepôts :

1. **OTIF (*On Time In Full*)** : % de commandes expédiées **complètes, sans erreur, avant le *cut-off***.
2. **Qualité / Zéro défaut** : 0 erreur de référence, 0 erreur de quantité, 0 casse, respect FEFO (DLC).
3. **Productivité** : lignes préparées / heure (picking) ou palettes manutentionnées / heure (cariste), distance parcourue optimisée.
4. **Sécurité & HSE (volet CACES)** : 0 choc rack, 0 palette renversée, klaxon aux intersections, fourches basses en circulation, prise de poste validée.

---

## 5. Modèle de données WMS cible pour le simulateur

Pour passer d’un générateur de missions isolées à un **vrai entrepôt vivant où tout est lié** :

- **`Location`** : `address` (`A09G-T04-N2-P1`), `checkDigit` (clé de contrôle 2 chiffres, ex. `47`), `zone` (`picking | reserve | dock | staging | control | packing | shipping | quarantine`), `abcClass` (`A | B | C`), `maxWeightKg`, `occupiedBy: sscc | null`.
- **`Sku`** : `code`, `name`, `sector`, `ean`, `cartonWeightKg`, `fragile`, `abcClass`, `rotationRule` (`FIFO | FEFO`), `cartonsPerPallet`.
- **`LogisticUnit` (palette / support)** : `sscc` (18 chiffres), `sku`, `lot`, `expiryDate` (pour FEFO), `cartonsCount`, `status` (`receiving | quarantine | available | reserved | packed | shipped`), `wrapped: boolean`, `labeled: boolean`.
- **`Wave` & `DockAppointment`** : vague de commandes liée à un **camion à quai** et un **chrono de *cut-off*** (ex. `Départ Quai 4 dans 12:00`).
- **`TaskQueue`** : file d’ordres WMS dynamique (`receiving`, `putaway`, `replenishment`, `picking`, `packing`, `loading`, `cross_dock`, `cycle_count`) qui se déclenchent en cascade :
  - *Ex. : un préparateur vide un emplacement picking → le WMS crée automatiquement une tâche `replenishment` urgente pour le cariste !*
  - *Ex. : une commande est finie au picking → elle passe en étape `Contrôle → Filmage → Étiquetage → Expédition` puis `Chargement Quai X` !*

---

## 6. Feuille de route produit (du socle actuel au simulateur 3PL complet)

1. **Étape 1 — Chaîne Process complète (Nord) + Vrai Stock WMS** *(prochaine étape logique)*
   - Remplacer les missions isolées par un **registre de stock vivant** (`LogisticUnit` avec SSCC, quantités réelles par palette, statuts).
   - Rendre actives les **zones process au nord** : après le picking Cat. 1A, passer par **Contrôle → Filmeuse** (la palette est réellement entourée d’un film étirable 3D !) → **Étiquetage SSCC** → **Expédition**.
   - Ajouter la **clé de contrôle d’emplacement** et les **erreurs possibles** (mauvaise palette, carton abîmé, respect du poids/fragilité).
2. **Étape 2 — Chariot à mât rétractable Cat. 5 & Réappro dynamique**
   - Engin **Cat. 5** (levée jusqu’à 6 m / niveaux 3 et 4, mât qui avance/recule, allées étroites) pour gérer la vraie réserve haute.
   - Lien direct entre métiers : quand un picking passe sous seuil, un ordre de **réassort urgent** tombe pour le Cat. 5.
3. **Étape 3 — Quais vivants, *Cut-off* & KPI de journée**
   - Planning de quais (arrivées camions réception + départs camions expédition avec **chrono *cut-off***).
   - **Cross-docking** + **Quarantaine / litiges** (palettes cassées ou lots périmés à écarter en réception) + **Inventaire tournant**.
   - **Bilan de journée 3PL** : OTIF, productivité, fiabilité stock, sécurité HSE.
4. **Étape 4 — Polish, Perf & Mode CACES (tuto/exam)**
   - Optimisation `RackSystem` / `Fittings` (60 fps constants), ambiances visuelles/sonores d’entrepôt, et enrichissement du mode tuto CACES (scoring + QCM).
