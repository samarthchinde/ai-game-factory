# Parivestra AI Game Factory

Describe a game idea, generate a validated Game Description Language (GDL) spec with specialist AI agents, compile it into a static Phaser 3 HTML5 game, run automated quality gates, and export packages for game portals.

> See [docs/FACTORY_CONTEXT.md](docs/FACTORY_CONTEXT.md) for the full architecture and Version 1 decisions.

## Version 1 Capabilities
- **12-Stage Pipeline & Specialist Agents:**
  - **Director, Content/Gameplay, Art/UI + Audio/Animation, AI Review, Distribution Copy** orchestrated via typed pipeline steps persisted in SQLite with real-time SSE streaming.
  - **2D Art & UI Polish Agent:** Generates coherent palettes, 6 visual themes (`cartoon`, `pixel`, `minimalist`, `fantasy`, `futuristic`, `casual`), layered animated backdrops, and procedural sprite/UI assets, backed by the unified **Asset Orchestrator** (`AssetStorage`, SHA-256 deduplication, SQLite provenance & rights metadata).
  - **Audio & Animation Agent:** Genre-matched procedural WebAudio SFX, looping background music synthesizer (with autoplay unlock and mute persistence), and tween/spritesheet animations.
  - **Gameplay Polish Agent:** Difficulty-tuned GDL generation across 2D mechanics (`quiz`, `guess`, `match`, `dodge`, `stack`, `draw`, `platformer`, `race`, `tower-defense`) plus an experimental **3D Prototype** (`prototype3d` via Three.js).
- **Open-Source 2D Asset Adapters:**
  - **Verified & Runtime-Active:** Kenney local asset catalog (`data/assets/packs/kenney/catalog.json`), Tiled (`.tmj` tilemap importer), Pixelorama (spritesheet + JSON frame importer), and deterministic procedural SVG/WebAudio fallbacks.
  - **Optional (Not Installed by Default):** ComfyUI (`http://127.0.0.1:8188`) behind `GpuWorkloadScheduler` (probed honestly; disabled when offline).
- **Automated QA & Self-Contained Exports:**
  - Computes QA `qualityScore` (0–100) and `publishReadiness`, and runs Playwright smoke tests (`QA_BROWSER=on`) across `390x844` (mobile portrait), `844x390` (mobile landscape), and `1280x720` (desktop).
  - Exports self-contained ZIP packages (`web`, `itch.io`, `portal`, `telegram`, `discord`, `crazygames`, `poki`, `gamedistribution`, `gamesnacks`, `youtube-playables`) including `assets/` and `manifest.json`.

## 5-Command Quick Start (Windows PowerShell / macOS / Linux)

```powershell
git clone https://github.com/samarthchinde/ai-game-factory
cd ai-game-factory
npm run setup
npm run doctor
npm run dev
```

Then open **http://localhost:5173** in your browser. The header badge will show **Server: OK**.

## Repository Layout

```text
ai-game-factory/
├── apps/
│   ├── server/       Fastify API, SQLite + migrations, job runner, static game host
│   └── web/          React + Vite + TypeScript creator app
├── packages/
│   ├── gdl/          GDL JSON Schemas, Ajv validator, starter templates
│   ├── runtime/      Phaser 3 runtime + mechanics library
│   ├── compiler/     Deterministic GDL -> static HTML5 game compiler
│   ├── llm/          OpenAI-compatible & mock LLM client + task router
│   ├── agents/       Typed pipeline orchestration + specialist agents
│   ├── qa/           Automated quality gates + Playwright playtester bot
│   └── adapters/     Platform export adapters + rights notes
├── docs/             Context, decisions, progress, team guide
├── scripts/          Cross-platform Node helper scripts (setup, dev, doctor)
└── data/             Git-ignored runtime data (SQLite DB, builds, exports)
```

## Environment Variables

Copy `.env.example` to `.env` (done automatically by `npm run setup`).

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode (`development` \| `production` \| `test`) |
| `LOG_LEVEL` | `info` | Pino log level |
| `PORT` | `8787` | Primary Fastify API server port |
| `GAMES_PORT` | `8788` | Separate-origin static server port for generated games |
| `DATA_DIR` | `./data` | Directory for SQLite database, builds, and exports |
| `PUBLIC_BASE_URL` | `http://localhost:8787` | Public base URL for the API server |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for the web app |
| `VITE_API_BASE_URL` | `http://localhost:8787` | API base URL used by `apps/web` |
| `LLM_PROVIDER` | `mock` | `mock` (offline/no GPU) or `openai` (local OpenAI-compatible API) |
| `LLM_MAIN_URL` | `http://localhost:11434/v1` | Main author LLM base URL (Unsloth / Ollama / llama.cpp) |
| `LLM_MAIN_MODEL` | `qwen3.5:4b` | Main author model identifier |
| `LLM_MAIN_KEY` | `ollama` | Bearer API key for the main LLM endpoint |
| `LLM_REVIEW_URL` | *(falls back to MAIN)* | Optional separate reviewer LLM base URL |
| `LLM_REVIEW_MODEL` | *(falls back to MAIN)* | Optional separate reviewer model identifier |
| `LLM_REVIEW_KEY` | *(falls back to MAIN)* | Optional separate reviewer API key |
| `LLM_TIMEOUT_MS` | `120000` | LLM HTTP request timeout in ms |
| `LLM_CONCURRENCY` | `1` | Max concurrent LLM requests |
| `QA_BROWSER` | `off` | Enable Playwright browser QA (`on` \| `off`) |

## Useful Scripts

- `npm run setup` — Install dependencies, build workspaces, create `.env` if missing
- `npm run doctor` — Check Node, `.env`, ports, `DATA_DIR`, `better-sqlite3`, LLM endpoint, Playwright
- `npm run dev` — Run `apps/server` and `apps/web` together
- `npm run typecheck` — Typecheck all workspaces
- `npm run lint` — Run ESLint across the repo
- `npm test` — Run all Vitest test suites
- `npm run build` — Build all workspaces
