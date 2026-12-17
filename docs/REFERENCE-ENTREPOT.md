# Référence entrepôt — pour la Phase 2 (et le look final, Phase 6)

Basé sur une vidéo réelle (entrepôt SNR, préparation de commandes sur chariot). Images dans `docs/reference/`.
But : construire un entrepôt **réaliste et crédible**, mais **générique** (pas le plan réel d'une entreprise).

## Rayonnages (palettiers)
- **Couleurs** : lisses (horizontales) **orange/rouge**, échelles (montants verticaux) **bleues**. Code couleur à respecter — c'est ce qui « fait entrepôt » instantanément.
- **Hauteur** : très hauts, ~5 à 7 niveaux. Dalles/lisses visibles à chaque niveau.
- **Contenu** : palettes bois **filmées** (film étirable translucide) + cartons bruns empilés. Varier les charges, certaines alvéoles vides.
- Les racks forment de **longues doubles rangées** dos à dos, séparées par des allées.

## Allées & sol
- **Allées larges** avec **longue perspective** (fuite marquée au fond).
- **Sol** : béton lissé **gris clair**, **réfléchissant** (reflets des luminaires et des lumières du chariot). Important pour le réalisme → matériau légèrement spéculaire + reflets.
- **Marquages au sol** jaunes (bords d'allées, zones piétons) à ajouter.

## Éclairage
- Rangées de **luminaires high-bay** au plafond, **blanc froid**, assez lumineux, plafond haut.
- Ambiance : grande halle, murs clairs, structure métallique en hauteur.

## Chariot (cat. 5 — préparateur / mât rétractable)
- **Projections lumineuses rouges au sol** autour du chariot (zones de sécurité) — détail très réaliste, à mettre tôt.
- **Terminal/scanner** embarqué (écran) pour la prépa de commandes.
- Fourches + mât ; conduite en allées.
- **Générique** : aucune marque réelle (pas de Fenwick/Toyota/BT…).

## Priorités de rendu (ordre)
1. **Phase 2** : géométrie correcte — racks orange/bleu instanciés, allées, sol gris réfléchissant simple, luminaires. Lisibilité d'abord.
2. **Phase 6** : PBR (matériaux béton/métal/carton/film), reflets du sol, éclairage high-bay soigné, lumières rouges au sol, léger post-process. C'est là qu'on vise le « photoréaliste », pas avant.

## Perf
- **Instancier** racks, montants, palettes (beaucoup d'objets répétés).
- Reflets du sol : technique peu coûteuse (SSR léger ou plan réfléchissant basse résolution), pas de ray tracing.
- Brouillard de distance léger pour masquer le fond des longues allées et gagner en profondeur.
