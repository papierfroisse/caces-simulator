# Mise en route — CACES Simulator

> Tout se fait **dans VS Code avec Claude Code** (c'est lui qui a un terminal sur ce PC). Rien d'installé pour tout le PC : les dépendances restent dans le projet, sur `E:`.

## 0. Prérequis (déjà sur le PC)
- Node 26 (via fnm), npm, Git, VS Code, Claude Code. Vérif : `E:\_INSTALLATION_DEV\3_VERIFIER.bat`.

## 1. Ouvrir le projet
Dans VS Code : ouvrir le dossier `E:\Dev\Projects\active\caces-simulator`, puis lancer Claude Code dedans.

## 2. Échafauder le projet (Claude Code le fait)
⚠️ Cette étape télécharge plusieurs centaines de Mo (fibre OK). Dans Claude Code :

```bash
# squelette Vite + React + TypeScript (dans le dossier courant)
npm create vite@latest . -- --template react-ts

# dépendances 3D / physique / état
npm install three @react-three/fiber @react-three/drei @react-three/rapier ecctrl zustand leva

# outillage dev (tests)
npm install -D vitest @types/three
```
> Si un conflit de versions apparaît (three / R3F / Rapier), l'agent **developpeur-3d** règle les lignes compatibles (Rapier v2 ⇄ R3F v9 / React 19) avant de continuer.

## 2bis. Mettre en place les agents et le MCP (2 commandes)
Les fichiers `.claude/` et `.mcp.json` n'ont pas pu être écrits à distance (protection Windows). Ils sont donc fournis dans `docs/` : à mettre en place une fois (dans Claude Code, PowerShell) :

```powershell
# copier les agents du projet dans .claude/agents/
New-Item -ItemType Directory -Force .claude\agents | Out-Null
Copy-Item docs\agents\*.md .claude\agents\

# créer .mcp.json (serveur de docs context7)
@'
{
  "mcpServers": {
    "context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"] }
  }
}
'@ | Set-Content -Encoding UTF8 .mcp.json
```

## 3. MCP (outils de l'IA)
- **context7** (docs à jour de three / R3F / Rapier) : configuré par l'étape 2bis. Au prochain lancement, Claude Code proposera de l'activer. S'il demande une clé, elle est gratuite sur context7.com.

## 4. (Optionnel, à partir de la Phase 1) Blender MCP pour les modèles 3D
Tant qu'on est en primitives (Phases 0–1), inutile. Quand on voudra de vrais modèles (chariot, entrepôt) :
1. Installer **Blender** (session utilisateur) + l'**addon `blender-mcp`** (dépôt `ahujasid/blender-mcp`, voir son README).
2. Lancer Blender, activer l'addon, démarrer le serveur MCP dans Blender.
3. Ajouter ce bloc à `.mcp.json` :
```json
"blender": { "command": "uvx", "args": ["blender-mcp"] }
```
→ Claude pourra alors créer/exporter des `.glb` depuis Blender. (Modèles génériques uniquement, jamais de marque réelle.)

## 5. (Optionnel) Skill physique prête
Il existe une skill Claude Code « r3f-physics » (patterns Rapier). On pourra l'ajouter plus tard si utile.

## 6. Lancer la Phase 0
Donner à Claude Code le contenu de **`docs/PROMPT-PHASE-0.md`** (ou juste : « Lis CLAUDE.md et docs/BRIEF.md, puis fais la Phase 0 »). Vérifier à l'écran, puis faire le point avant la Phase 1.
