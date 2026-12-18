# Guide Démarrage Express — Unreal Engine 5.9 + Blender 5.3 + MCP

## 1. Ouvrir le projet Unreal Engine 5.9 (sur `E:`)
Double-clique sur `ue5/WarehouseSim3PL.uproject` (ou lance-le depuis le Launcher Epic).
Le projet est préconfiguré avec :
- **Lumen GI & Reflections** + **Nanite** + **Virtual Shadow Maps**
- **Chaos Vehicles Plugin** (physique véhicules/chariots)
- **Python Script Plugin** + **Remote Execution** déjà activé (`239.0.0.1:6766`) pour **Unreal MCP sans aucune compilation C++**.

## 2. Générer l’entrepôt 3PL (152 m × 82 m) en 1 clic dans UE 5.9
Une fois `WarehouseSim3PL.uproject` ouvert dans UE 5.9 :
1. Menu **Tools → Execute Python Script…**
2. Sélectionne `ue5/Scripts/build_warehouse_ue5.py`
3. UE 5.9 crée et sauvegarde `/Game/Maps/L_Warehouse3PL` avec le hall, les 20 allées + tunnel central, les 10 quais (6 remorques), les 5 zones process nord et les luminaires **Lumen High-Bay** !
4. Ouvre **Window → Fab** dans UE 5.9 pour appliquer de vrais matériaux **Quixel Megascans gratuits** (béton lissé, acier peint, palettes, cartons Nanite).

## 3. Connecter les serveurs MCP (Unreal 5.9 + Blender 5.3)

### A. Unreal MCP (`runreal/unreal-mcp`, zéro C++)
Dans `.mcp.json` (ou la config MCP de ton client) :
```json
{
  "mcpServers": {
    "unreal": {
      "command": "npx",
      "args": ["-y", "@runreal/unreal-mcp"]
    }
  }
}
```
*(UE 5.9 expose déjà Python Remote Execution sur `239.0.0.1:6766` grâce à `ue5/Config/DefaultEngine.ini`.)*

### B. Blender 5.3 MCP (`mcp-for-blender`)
1. Installer `uv` si besoin : `pip install uv`
2. Lancer le setup automatique :
   ```powershell
   uvx mcp-for-blender setup --yes
   ```
3. Dans Blender 5.3 : *Edit → Preferences → Add-ons* → activer **MCP for Blender**, puis dans le panneau `N` → cliquer **Connect to MCP Server** (port `9876`).

## 4. Pipeline Vrais Modèles 3D Chariots (GrabCAD / Sketchfab / Rodin / Meshy → UE 5.9)
1. Pose les fichiers bruts téléchargés (`.glb`, `.fbx`, `.obj`) dans `ue5/Assets/Vehicles/raw/`.
2. Lance le nettoyage + rigging **Skeletal Mesh Chaos Vehicle + Mât** dans Blender 5.3 :
   ```powershell
   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender/rig_for_ue5.py -- --input ue5/Assets/Vehicles/raw/mon_chariot.glb --cat cat5 --name Cat5_ReachTruck
   ```
3. Importe le fichier généré `ue5/Assets/Vehicles/Cat5_ReachTruck_UE5.fbx` dans UE 5.9 → **Skeletal Mesh + ChaosVehicleWheel (roues avant motrices, roues arrière directrices 78°)** !
