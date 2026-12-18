# Dossier technique de production — Toyota 8FBMT25 (Traigo 80)

> Référence technique partagée entre l'équipe véhicule (Blender 5.3) et l'intégration Unreal Engine 5.9 (`ue5/`).

## 1. Fiche technique de référence (Configuration mât V — 3 300 mm)

| Caractéristique | Valeur de référence |
| --- | --- |
| Constructeur / Modèle | Toyota Material Handling — **8FBMT25 (Traigo 80)** |
| Motorisation | Électrique 80 V / 700 Ah |
| Capacité nominale | **2 500 kg** (centre de charge 500 mm) |
| Poids en service | **4 809 kg** (dont batterie **1 863 kg** avec masse & position propres) |
| Répartition masses à vide | 2 415 kg avant / 2 394 kg arrière |
| Répartition masses en charge (2 500 kg) | 6 253 kg avant / 1 056 kg arrière |
| Empattement | **1 720 mm** |
| Voie avant / arrière | **986 mm** / **940 mm** |
| Pneus avant / arrière | `23 × 9-10 SE` (2 motrices AV) / `18 × 7-8 SE` (2 directrices AR) |
| Rayon de giration | **2 138 mm** |
| Longueur totale avec fourches | **3 429 mm** (2 429 mm jusqu'à face des fourches) |
| Largeur totale | **1 195 mm** |
| Hauteur toit de protection | **2 215 mm** |
| Hauteur mât abaissé / déployé (V 3300) | **2 235 mm** / **3 999 mm** (levée libre 120 mm) |
| Inclinaison mât | 5° avant / 8° arrière |
| Garde au sol | 95 mm sous mât / 115 mm centrale |
| Traction / Levage | 20 kW / 25,5 kW |
| Vitesse à vide / en charge | 20 km/h / 19 km/h |
| Vitesse levée (à vide / en charge) | 0,63 m/s / 0,46 m/s (descente en charge : 0,56 m/s) |
| Hydraulique accessoires | 160 bar / 40 l/min |

## 2. Variantes de mâts configurables

- **V** : Mât standard (3 000–4 500 mm) — *première configuration de référence : V 3 300 mm*
- **FV / FW** : Mâts avec levée libre (3 000–4 000 mm)
- **FSV / FSW** : Mâts grande hauteur avec levée libre (4 300–6 540 mm)

*La capacité résiduelle doit être pilotée par le tableau constructeur (`ST_LoadChart`) selon le mât, la hauteur, le centre de charge et les accessoires.*

## 3. Arborescence Blender 5.3 & Convention UE 5.9

- **Unités** : métrique (mètre), échelle `(1, 1, 1)` avant export.
- **Repère** : `+X` = avant (fourches), `+Z` = haut, origine au centre du châssis au sol (`Z = 0`).
- **Collections Blender** : `00_REFERENCE`, `01_CHASSIS`, `02_DRIVETRAIN`, `03_FRONT_AXLE`, `04_REAR_STEERING`, `05_MAST` (`MA_Outer`, `MA_Inner_01`, `MA_Inner_02`, `MA_Rollers`, `MA_Chains`, `MA_Pulleys`, `MA_Lift_Cylinders`, `MA_Hoses`), `06_CARRIAGE` (`CA_Frame`, `CA_Fork_L`, `CA_Fork_R`, `CA_Locks`, `CA_Side_Shift`), `07_OPERATOR`, `08_BODY`, `09_LIGHTING`, `10_MATERIALS`, `11_COLLISION_REFERENCE`.
- **LOD** : `LOD0` (studio détaillé), `LOD1` (jouable), `LOD2` (distance).

## 4. Architecture Unreal Engine 5.9

- **Blueprint principal** : `BP_Toyota_8FBMT25` (composants `BPC_Drive`, `BPC_Steering`, `BPC_Braking`, `BPC_Mast`, `BPC_Hydraulics`, `BPC_Forks`, `BPC_Load`, `BPC_Stability`, `BPC_Electrical`, `BPC_Controls`, `BPC_Inspection`, `BPC_Interaction`).
- **Structures Data-Driven** : `ST_ForkliftConfig`, `ST_MastConfig`, `ST_WheelConfig`, `ST_HydraulicConfig`, `ST_BatteryConfig`, `ST_LoadChart`, `ST_ControlConfig`, `ST_StabilityConfig`.
- **Intégration dans ce dépôt** : placer les `.blend` dans `scripts/blender/` et les `.fbx` dans `ue5/Assets/Vehicles/` ; l'import automatisé dans `/Game/Vehicles/` est piloté par `ue5/Scripts/`.
