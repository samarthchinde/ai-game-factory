# 2D AI Game Factory — Comprehensive Technical Architecture & Authenticity Audit

**Date:** 2026-12-21  
**Branch:** `feat/asset-orchestrator-foundation`  
**Commits Audited:** `dd7e7dc` (Phase 2.6), `92e47b6` (Quiz contrast fix)  
**Mode:** Read-Only Technical Audit (no code or architecture changes performed)

---

## 1. Executive Summary

The Parivestra 2D AI Game Factory has a **real, working 12-stage pipeline**, a **real OpenAI-compatible LLM integration with Unsloth (`unsloth/Qwen3.5-4B-GGUF` at `http://localhost:8888/v1`)**, real SQLite persistence, a deterministic Phaser 3 compiler, an 8-gate QA runner with 3-viewport Playwright verification, and self-contained ZIP export packaging.

However, **generated 2D games look visually basic and feel repetitive** for five concrete, verified architectural reasons:

1. **One-Shot Example Anchoring in `buildContentPrompt` (`HARDCODED` / `VERIFIED`):** `packages/llm/src/prompts.ts:48-60` includes a single concrete JSON example per mechanic (e.g., `platformer` with `playerColor: "#38bdf8"`, `gravity: 760`, `jumpForce: 390`, `moveSpeed: 220`, `coinsPerLevel: 8`, `enemiesPerLevel: 3`, `spikesPerLevel: 2`). `Qwen3.5-4B` copies those exact values verbatim across completely different prompts (*Lost Temple: The Crystal Quest* and *Jungle Quest: Emerald Run* share identical physics, colors, and counts).
2. **`DATA_DIR` / `process.cwd()` Mismatch Bypasses Installed Kenney Pack (`NOT CONNECTED` under `npm run dev`):** When running via `npm run dev`, `apps/server` runs with `cwd = M:\AI Game factory\apps\server` and `DATA_DIR=./data` (`apps/server/data/`). `KenneyCatalogAdapter` (`packages/agents/src/assets/adapters/kenney-adapter.ts:165`) looks in `apps/server/data/assets/packs/kenney/catalog.json`, while the 433-asset Kenney pack is installed at repo root `M:\AI Game factory\data\assets\packs\kenney\`. Consequently, `Lost Temple: The Crystal Quest` fell back 100% to `procedural-svg`!
3. **Hardcoded Asset Slot & Keyword Matching + Wrong Genre Asset Requests (`HARDCODED` / `PARTIALLY VERIFIED`):** `art-ui-agent.ts:160-241` always requests the same 6 slots (`backdrop`, `player`, `platform`, `collectible`, `enemy`, `prop`) regardless of genre (even `quiz` games receive platformer PNGs), and even when Kenney is found, `KenneyCatalogAdapter` deterministically picks top-scoring PNGs from `New Platformer Pack (1.1)` rather than matching specific prompt entities (e.g., temple crystals, bats, ocean creatures).
4. **Shared Static Phaser Runtime & Procedural Geometry (`HARDCODED` / `VERIFIED`):** The LLM **never** writes gameplay mechanics, level geometry, or UI layouts. Every game runs the same prebuilt `runtime.js` (`BootScene` → `MenuScene` → `PlayScene` → `ResultsScene`) and one of 9 fixed TypeScript mechanic modules. For `platformer`, `createPlatformerState` (`platformer-logic.ts`) generates levels deterministically from `seed` + `levels` + `coinsPerLevel` — ignoring prompt concepts like *"three magical crystals"* or *"flying bats vs. jungle slimes"*.
5. **Deterministic Audio & Uninstalled Optional Raster AI (`HARDCODED` / `NOT CONNECTED`):** `AudioAndAnimationAgent` (`audio-animation-agent.ts`) makes **0 LLM calls** (100% deterministic WebAudio). ComfyUI (`http://127.0.0.1:8188`) is not installed locally, so raster AI generation is offline.

---

## 2. Actual Architecture Diagram

```text
[Creator Web App (React + Vite, :5173)]
   |-- POST /api/projects (prompt + options)
   v
[Fastify API Server (apps/server, :8787)]
   |-- SqliteProjectRepository -> SQLite (projects, jobs, job_steps, agent_runs, versions, assets, builds, qa_reports, reviews, exports)
   |-- JobRunner.enqueueGenerate() -> runGenerationPipeline() (packages/agents/src/pipeline.ts)
   v
[12-Stage Typed Pipeline]
   1. moderate_prompt      -> checkTextSafety() [local blocklist, no LLM]
   2. director             -> LLMRouter('plan') -----> Unsloth :8888/v1 (Qwen3.5-4B)
   3. content              -> GameplayPolishAgent ---> LLMRouter('content') -> Unsloth :8888/v1
   4. theme                -> Promise.all([
                                ArtAndUIPolishAgent -> LLMRouter('theme') -> Unsloth :8888/v1
                                                    -> AssetOrchestrator: pixelorama -> kenney -> comfyui -> procedural-svg
                                                    -> (optional) tiled (.tmj)
                                AudioAndAnimationAgent [deterministic WebAudio, no LLM]
                              ])
   5. translate            -> (skipped if locales.length <= 1; else LLMRouter('translate'))
   6. assemble             -> assembleSpecObject() + normalizeSpec() + validateSpec() (up to 3 repair loops)
   7. save_version         -> versions + assets tables
   8. compile              -> compile() (packages/compiler): index.html + runtime.js + game.json + runtime-config.json + manifest.json + assets/*
   9. qa_gates             -> runGates() (packages/qa): 8 gates (incl. optional 3-viewport Playwright)
  10. review               -> LLMRouter('review') ---> Unsloth :8888/v1 (warn-only on failure)
  11. distribution_copy    -> LLMRouter('distribution') -> Unsloth :8888/v1 (fallback on failure)
  12. done                 -> project status = 'ready_for_review'
   v
[Static Game Server (:8788 /play/:id/:v/)] & [ZIP Export Adapters (packages/adapters)]
```

---

## 3. Complete Agent Execution Map

| Agent / Stage | Source File & Function | Provider / Model | Actually Invoked on Live Run? | Consumed Downstream? | Overridden / Fixed Logic | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **Director Agent** | `packages/agents/src/pipeline.ts:256-346`, `buildPlanPrompt` (`packages/llm/src/prompts.ts:10-41`) | `openai-main` / `unsloth/Qwen3.5-4B-GGUF` | **Yes** (`5,615 ms` on *Lost Temple*) | **Yes** (`plan` drives `content`, `theme`, `ui.hud`, `title`) | `artStyle`, `difficulty`, `gameType`, `mechanic`, `locales` overridden if user selected explicit options in UI (`pipeline.ts:288-323`) | **VERIFIED** |
| **Content / Gameplay Agent** | `packages/agents/src/specialists/gameplay-polish-agent.ts:10-160`, `buildContentPrompt` (`prompts.ts:43-84`) | `openai-main` / `unsloth/Qwen3.5-4B-GGUF` | **Yes** (`13,354 ms` on *Lost Temple*) | **Yes** (`params` & `content` stored in `spec.mechanic`) | Difficulty clamping (`easy`/`hard`), `seed` hash, `checkpoints: true`, `combatEnabled` regex, `minJump` clamp (`gameplay-polish-agent.ts:69-158`). Example JSON in prompt causes parameter cloning | **VERIFIED** *(with prompt anchoring)* |
| **Art & UI Polish Agent** | `packages/agents/src/specialists/art-ui-agent.ts:95-299`, `buildThemePrompt` (`prompts.ts`) | `openai-main` / `unsloth/Qwen3.5-4B-GGUF` + `AssetOrchestrator` | **Yes** (`2,775 ms` on *Lost Temple*) | **Partial** (`palette`, `fontFamily`, `emoji`, `assets[]`) | `artStyle`, `backgroundStyle`, `fontFamily` fallback come from `STYLE_DEFAULTS` (`art-ui-agent.ts:34-80`). Asset slots are hardcoded to 6 fixed IDs (`backdrop`, `player`, `platform`, `collectible`, `enemy`, `prop`) | **PARTIALLY VERIFIED** |
| **Audio & Animation Agent** | `packages/agents/src/specialists/audio-animation-agent.ts:39-96` | None (Deterministic TS) | **Yes** (0 ms, in `Promise.all`) | **Yes** (`spec.audio`, 2 `procedural-webaudio` asset records) | 100% deterministic `genreForMechanic(mechanic, tone)`; `sfxVolume: 0.75`, `music.volume: 0.3` hardcoded | **HARDCODED** *(no LLM)* |
| **Review Agent** | `packages/agents/src/pipeline.ts:593-630`, `buildReviewPrompt` (`prompts.ts`) | `openai-main` / `unsloth/Qwen3.5-4B-GGUF` (or `LLM_REVIEW_*`) | **Yes** (`9,671 ms` on *Lost Temple*) | **Yes** (`reviews` table, `ai_review`) | Non-critical: wrapped in `try/catch` (`pipeline.ts:624-627`) — warns and continues if LLM fails | **VERIFIED** |
| **Distribution Agent** | `packages/agents/src/pipeline.ts:633-668`, `buildDistributionPrompt` (`prompts.ts`) | `openai-main` / `unsloth/Qwen3.5-4B-GGUF` | **Yes** (`6,272 ms` on *Lost Temple*) | **Yes** (`listingJson` on `versions`, `listing.json` in ZIP) | Non-critical: falls back to generic `{ titleOptions: [plan.title], description: prompt, tags: [plan.mechanic, 'html5', 'game'] }` on failure (`pipeline.ts:659-668`) | **VERIFIED** |
| **Translate Stage** | `packages/agents/src/pipeline.ts:482-509` | `openai-main` (only if `locales.length > 1`) | **Skipped** for `["en"]` | N/A | Conditionally skipped when `plan.locales.slice(1).length === 0` (`pipeline.ts:486`) | **BYPASSED (Expected)** |

---

## 4. Live LLM Integration Findings

- **Gateway (`packages/llm/src/router.ts:53-147`):** `LLMRouter.callJSON()` serializes requests via `Semaphore(LLM_CONCURRENCY=1)`, strips `<think>` blocks and markdown fences (`json-extract.ts`), repairs common JSON syntax errors, validates with a callback, and retries up to `maxRetries = 3` at `temperature = 0.1` appending exact validation errors.
- **Provider (`packages/llm/src/openai-provider.ts`):** Uses `OpenAICompatibleProvider` against `http://localhost:8888/v1/chat/completions` with `Authorization: Bearer <LLM_MAIN_KEY>` and `LLM_TIMEOUT_MS` (`120000 ms`) `AbortController`.
- **No Silent Mock Fallback (`VERIFIED`):** `apps/server/src/job-runner.ts:53-58` throws `LLMError('LLM_NOT_CONFIGURED', ...)` when `LLM_PROVIDER !== 'mock'` and `LLM_MAIN_URL` is empty. Unreachable endpoints fail jobs cleanly (`[LLM_UNREACHABLE @ director]`).
- **Actual DB Evidence (`apps/server/data/factory.db`):**
  - *Lost Temple: The Crystal Quest* (`b787036b-16fa-45a9-a096-2f2e1d3a7b79`): **5** `agent_runs` rows, all `provider = 'openai-main'`, `model = 'unsloth/Qwen3.5-4B-GGUF'`.
  - *Jungle Quest: Emerald Run* (`84d7b899-47dd-4ad5-a703-c5bbf0cc7eae`): **5** `agent_runs` rows (`openai-main`).
  - *Neon Circuit Breaker* (`e6d6b91f-b8e4-4e52-882b-9711f5d17cdf`): **7** `agent_runs` rows (`review` retried twice).

---

## 5. Hardcoded Logic Inventory (By 2D Genre)

| Aspect | `platformer` | `dodge` | `quiz` / `guess` / `match` / `stack` / `draw` / `race` / `tower-defense` |
| --- | --- | --- | --- |
| **Title, Description, Tags, Share Text** | **LLM** (`director`, `distribution`) | **LLM** (`director`, `distribution`) | **LLM** (`director`, `distribution`) |
| **Core Params & Physics** | **LLM** — *severely anchored* to `prompts.ts:57` example (`gravity:760, jumpForce:390, moveSpeed:220, lives:3, levels:3, coinsPerLevel:8`) + difficulty clamps (`gameplay-polish-agent.ts:126-158`) | **LLM** + difficulty clamps (`gameplay-polish-agent.ts:84-97`) | **LLM** (`quiz` questions, `guess` clues, `match` pairs, `draw` prompts) + difficulty clamps |
| **Level Layout & Entities** | **Procedural Engine** (`platformer-logic.ts` + `platformer-level-gen.ts`): deterministic platforms, coins, spikes, patrol/chase enemies from `seed`. Custom quest items (e.g. *"three magical crystals"*, *"flying bats"*) are **ignored** | **Procedural Engine** (`dodge-logic.ts`): falling obstacles/collectibles | **Reusable Engine** (`quiz-mechanic.ts`, etc.) |
| **Visual Theme & Palette** | **LLM** (`palette`, `emoji`) + **Hardcoded** `STYLE_DEFAULTS` (`backgroundStyle`, `fontFamily` fallback) | **LLM** (`palette`, `emoji`) + **Hardcoded** `STYLE_DEFAULTS` | **LLM** (`palette`, `emoji`) + **Hardcoded** `STYLE_DEFAULTS` |
| **Assets Requested** | **Hardcoded 6 slots** (`backdrop`, `player`, `platform`, `collectible`, `enemy`, `prop`) + optional `tiled` | **Hardcoded same 6 slots** (including `platform`!) | **Hardcoded same 6 slots** (even `quiz` gets `platform`, `enemy`, `collectible`!) |
| **Audio & Music** | **Hardcoded** (`arcade` WebAudio synth) | **Hardcoded** (`arcade` WebAudio synth) | **Hardcoded** (`genreForMechanic`) |
| **Phaser Scenes & UI** | **Shared Engine** (`BootScene`, `MenuScene`, `PlayScene`, `ResultsScene`) | **Shared Engine** | **Shared Engine** |

---

## 6. Open-Source Repository & Integration Matrix

| Integration | Version / Path | Adapter | Invocation & Runtime Evidence | Status Category |
| --- | --- | --- | --- | --- |
| **Phaser 3** | `phaser` (bundled into `packages/runtime/dist/runtime.js`, 2.19 MB) | Built-in runtime | Executed in Playwright across 9 viewports | **1. Dependency installed and runtime verified** |
| **Three.js** | `three` (`packages/runtime/src/three/prototype3d.ts`) | `GameFactory3AAdapter` | Used only when `mechanic === 'prototype3d'` (out of 2D scope) | **1. Dependency installed and runtime verified** *(3D only)* |
| **Unsloth + Qwen3.5-4B-GGUF** | `http://localhost:8888/v1`, `unsloth/Qwen3.5-4B-GGUF` | `OpenAICompatibleProvider` | Live HTTP `/v1/chat/completions` & `/v1/models` verified in `factory.db` and Phase 2.6 E2E | **1. Dependency installed and runtime verified** |
| **Kenney New Platformer Pack (1.1)** | `data/assets/packs/kenney/` (433 CC0 PNGs, `catalog.json`) | `KenneyCatalogAdapter` (`kenney-adapter.ts`) | Works when `cwd`/root `DATA_DIR` matches repo root (`Jungle Slime Hunter`); **fails probe (`reachable: false`) under `npm run dev`** because `apps/server` resolves `./data` to `apps/server/data/` | **2. Local asset pack installed and runtime verified** *(with `DATA_DIR` bug under `npm run dev`)* |
| **Tiled** | `.tmj` JSON format | `TiledCatalogAdapter` (`tiled-adapter.ts`) | Optional pre-exported `.tmj` file import (`data/assets/packs/tiled/` does not exist unless manually populated); tested in `phase2-adapters.test.ts` | **3. Import adapter implemented and tested** *(no automatic generation; manual import)* |
| **Pixelorama** | Spritesheet PNG + JSON | `PixeloramaCatalogAdapter` (`pixelorama-adapter.ts`) | Pre-exported spritesheet + JSON import (`data/assets/packs/pixelorama/` empty unless manually populated); tested in `phase2-adapters.test.ts` | **3. Import adapter implemented and tested** *(no automatic generation; manual import)* |
| **ComfyUI** | Expected `http://127.0.0.1:8188` | `ComfyUIAdapter` (`comfyui-adapter.ts`) | `GET /system_stats` returns `fetch failed` (not installed locally) | **4. API adapter implemented but service unavailable** |
| **FLUX.2 / `flux-provider.ts`** | `packages/agents/src/providers/flux-provider.ts` | Fallback generator | Only called if `AssetOrchestrator` throws/returns 0 assets; wraps `procedural-svg.ts` | **6. Implemented but not connected** *(no live FLUX endpoint; SVG fallback)* |

---

## 7. Asset Generation & Consumption Trace (*Lost Temple: The Crystal Quest*)

- **Asset Requests:** `art-ui-agent.ts` issued **6** visual requests + **1** optional `tilemap` request + **2** audio records.
- **Why *Lost Temple* Got 0 Kenney PNGs:** Under `npm run dev`, `apps/server/data/assets/packs/kenney/catalog.json` does not exist, so `KenneyCatalogAdapter.probe()` returned `reachable: false`. `ComfyUIAdapter.probe()` returned `reachable: false`. All 6 visual slots fell back to `ProceduralSvgAdapter` (`provider: "procedural-svg"`, `format: "svg"`, stored in `apps/server/data/assets/objects/<sha256>.svg`).
- **Consumption:** `compile()` (`packages/compiler/src/index.ts`) copied all 6 `.svg` files into `assets/` and recorded SHA-256 hashes in `manifest.json`. `BootScene.ts` loaded them as `gf_asset_player`, `gf_asset_platform`, `gf_asset_collectible`, `gf_asset_enemy`, `gf_asset_prop`, `gf_asset_backdrop`.
- **Why Visual Quality Remains Weak:**
  1. When Kenney is missed (`npm run dev`), `procedural-svg.ts` draws **64–128px geometric SVG shapes** keyed only by `artStyle` + `palette` (every `cartoon` platformer gets the same SVG hero silhouette, coin circle, and slime blob, just recolored).
  2. When Kenney IS found (root `DATA_DIR`), `KenneyCatalogAdapter` selects from a single platformer pack for *every* genre (so an ocean quiz or neon dodge game still receives platformer tiles/characters if Kenney matches).
  3. `player` is loaded via `this.load.image` (single static frame) rather than a multi-frame spritesheet, so `character-anim.ts` falls back to procedural squash/stretch tweens.

---

## 8. Complete 12-Stage Pipeline Analysis

Observed durations from *Lost Temple: The Crystal Quest* (`apps/server/data/factory.db`, `job_steps`) are **100% authentic**:

| # | Stage | Function / File | Observed Duration | Real Work Performed? |
| --- | --- | --- | --- | --- |
| 1 | `moderate_prompt` | `checkTextSafety` (`pipeline.ts:249`) | `6 ms` | **Yes** — synchronous regex/blocklist check |
| 2 | `director` | `router.callJSON('plan')` (`pipeline.ts:256`) | `5.6 s` | **Yes** — live Unsloth HTTP call (`5,615 ms`) |
| 3 | `content` | `runGameplayPolishAgent` (`pipeline.ts:350`) | `13.4 s` | **Yes** — live Unsloth HTTP call (`13,354 ms`) |
| 4 | `theme` | `runArtAndUIPolishAgent` + `runAudioAndAnimationAgent` (`pipeline.ts:369`) | `2.8 s` | **Yes** — live Unsloth HTTP call (`2,775 ms`) + local `AssetOrchestrator` probe & SVG generation |
| 5 | `translate` | `router.callJSON('translate')` (`pipeline.ts:482`) | `skipped` | **Yes** — legitimately skipped for single locale `["en"]` |
| 6 | `assemble` | `assembleSpecObject` + `validateSpec` (`pipeline.ts:512`) | `17 ms` | **Yes** — in-memory Ajv schema + semantic validation |
| 7 | `save_version` | `saveVersion` + `saveAssets` (`pipeline.ts:557`) | `~3 ms–3 s` | **Yes** — SQLite transaction inserts (`versions` + 8 `assets` rows) |
| 8 | `compile` | `compile()` (`pipeline.ts:564`) | `19 ms` | **Yes** — copies `runtime.js` (2.19 MB), writes `index.html`, `game.json`, `assets/*`, hashes `manifest.json` |
| 9 | `qa_gates` | `runGates()` (`pipeline.ts:582`) | `12 ms` *(browser off)* / `~1 s` *(browser on)* | **Yes** — 7 static/hash/safety gates run in ~12 ms; Gate 8 (`browser_smoke`) skips when `QA_BROWSER=off` (default in `.env`!) |
| 10 | `review` | `router.callJSON('review')` (`pipeline.ts:595`) | `9.7 s` | **Yes** — live Unsloth HTTP call (`9,671 ms`) |
| 11 | `distribution_copy` | `router.callJSON('distribution')` (`pipeline.ts:635`) | `6.3 s` | **Yes** — live Unsloth HTTP call (`6,272 ms`) |
| 12 | `done` | `updateProject('ready_for_review')` (`pipeline.ts:671`) | `2 ms` | **Yes** — SQLite status update |

**No stage fabricates completion.** Very short durations (`6 ms`, `17 ms`, `19 ms`, `12 ms`) correspond to synchronous CPU/disk operations and `QA_BROWSER=off` in `.env`.

---

## 9. Compiler & Runtime Analysis

- **Compiler (`packages/compiler/src/index.ts`):** Deterministically validates GDL, copies `runtime.js`, writes `index.html` (strict CSP, zero external URLs), `game.json`, `runtime-config.json`, `assets/*`, and SHA-256 `manifest.json`. Enforces 3 MB warn / 6 MB max budget. **VERIFIED.**
- **Runtime (`packages/runtime/src/`):** All 2D games boot the exact same 4 Phaser scenes (`BootScene`, `MenuScene`, `PlayScene`, `ResultsScene`) and dispatch to `packages/runtime/src/mechanics/registry.ts` based on `spec.mechanic.type`.
- **GDL Control:** GDL controls mechanic selection, palette, font, audio preset, UI labels/HUD toggles, and mechanic params (`gravity`, `lives`, `levels`, `questions`, etc.). GDL **cannot** express custom level geometry, multiple distinct enemy AI archetypes in one level, custom win items (like 3 crystals vs. coins), or custom UI layouts.

---

## 10. Unsloth 50-Request Monitor Investigation

- **Requests per Game (Proven from `factory.db` `agent_runs`):**
  - *Lost Temple: The Crystal Quest*: **5** `/v1/chat/completions` requests (`plan`, `content`, `theme`, `review`, `distribution`).
  - *Jungle Quest: Emerald Run*: **5** requests.
  - *Neon Circuit Breaker*: **7** requests (5 stages + 2 retries on `review`).
  - Multi-locale games add +1 request per extra locale (`translate`).
- **Background Health Polling (`apps/web/src/components/ModelStatusBar.tsx:67`):** Polls `GET /api/doctor` every **30,000 ms**, which triggers `GET http://localhost:8888/v1/models`.
- **Application Limits:** `LLMRouter` (`packages/llm/src/router.ts`) has **zero** 50-request cap (only `maxRetries = 3` per call and `Semaphore(1)`).
- **Conclusion:** **Option B / D — Rolling recent-history display/retention cap of 50 requests in the Unsloth API Monitor UI**, NOT a model limit and NOT 50 requests per game. *(Exact Unsloth server UI source is external to this repository.)*

---

## 11. Manual vs. Automated Operations

- **A. Fully Automated Per-Game Operations:** Prompt moderation, 5-agent LLM planning/content/theme/review/distribution calls, asset orchestration & SHA-256 storage, GDL assembly/repair/validation, Phaser HTML5 compilation, 7 static QA gates (+ Playwright when `QA_BROWSER=on`), SQLite persistence, and ZIP packaging (`exportGame`).
- **B. Manual Operations:** Starting Unsloth & loading `Qwen3.5-4B-GGUF`, starting backend/frontend (`npm run dev`), installing Kenney packs (and currently configuring `DATA_DIR` consistently), creating/exporting Tiled `.tmj` or Pixelorama spritesheets, installing/starting ComfyUI (optional), human review approval (`POST .../review`), and manually uploading exported ZIPs to external portals (`itch.io`, `CrazyGames`, `Poki`, `Telegram`, `Discord`).

---

## 12. Game-Quality Root-Cause Analysis & Cross-Game Comparison

| Dimension | *Lost Temple: The Crystal Quest* (`factory.db`) | *Jungle Slime Hunter* (P2.6 E2E) | *Neon Void Weave* (P2.6 E2E) | *Ocean Trivia Dive* (P2.6 E2E) |
| --- | --- | --- | --- | --- |
| **Mechanic** | `platformer` | `platformer` | `dodge` | `quiz` |
| **Asset Provider** | `procedural-svg` (Kenney missed via `DATA_DIR` mismatch!) | `kenney` PNGs (`New Platformer Pack`) | `procedural-svg` | `kenney` PNGs (`New Platformer Pack`) |
| **Gameplay Distinctness** | Same `platformer` engine & params (`760/390/220`) as *Jungle Quest* | Same `platformer` engine, Kenney sprites | `dodge` engine, futuristic palette | `quiz` engine, 10 marine trivia Qs |
| **QA Score (`qualityScore`)** | `93 / 100` (`QA_BROWSER=off` skips 7 of 10 browser pts) | `100 / 100` (`QA_BROWSER=on`) | `100 / 100` (`QA_BROWSER=on`) | `100 / 100` (`QA_BROWSER=on`) |

**Why QA `93–100/100` ≠ Commercial Publishability:** `packages/qa/src/index.ts:357-450` scores technical compliance (valid GDL, SHA-256 manifest, zero external URLs, PII check, browser boot without errors). For `platformer`, `visualScore` is floored at `>= 82` (`index.ts:435-438`) even when `procedural-svg` geometric shapes are used or when prompt-requested features (3 crystals, flying bats) are absent.

---

## 13. Security & Reliability Observations

- **PASS:** Strict CSP in compiled `index.html`, SHA-256 `manifest.json` integrity, path traversal guards on `/api/exports/:id/download` and `KenneyCatalogAdapter`, secret redaction in `/api/doctor`, and no silent `MockProvider` fallback.
- **Reliability Gap:** `.env` defaults `QA_BROWSER=off` (`DATA_DIR=./data`), so `npm run dev` skips browser QA by default and resolves `DATA_DIR` relative to `apps/server` instead of repo root.

---

## 14. Critical Issues Ranked by Severity

1. **HIGH — `DATA_DIR=./data` CWD Mismatch Bypasses Kenney Pack under `npm run dev`:** `apps/server` resolves `./data` to `apps/server/data/`, missing `M:\AI Game factory\data\assets\packs\kenney\`. Every game generated via `npm run dev` falls back to basic `procedural-svg` shapes.
2. **HIGH — `buildContentPrompt` One-Shot Example Anchoring (`packages/llm/src/prompts.ts:48-60`):** `Qwen3.5-4B` copies physics, enemy/coin counts, and colors verbatim across unrelated prompts.
3. **HIGH — Fixed 6-Slot Asset Requests Ignore Genre & Prompt Entities (`art-ui-agent.ts:160-241`):** Every 2D game requests the same 6 platformer-shaped slots (`backdrop`, `player`, `platform`, `collectible`, `enemy`, `prop`), causing `quiz`/`dodge` games to pull platformer assets or generic SVGs.
4. **MEDIUM — Static Procedural Level & Mechanic Limits (`platformer-logic.ts`):** Prompt-specific objectives (e.g., *"collect three magical crystals"*, *"flying bats + slimes"*) have no representation in GDL `PlatformerParams` or `platformer-logic.ts`.
5. **MEDIUM — QA Visual/Gameplay Score Inflated for Basic Assets (`packages/qa/src/index.ts:435-438`):** `platformer` receives `visualScore >= 82` even on procedural SVG placeholders, masking weak visual quality.

---

## 15. Recommended Correction Roadmap (For Approval)

1. **Fix `DATA_DIR` / Kenney Root Resolution (Quick Win):** Resolve `KenneyCatalogAdapter` (and `DATA_DIR`) relative to monorepo root or fallback-search `../../data/assets/packs/kenney` so `npm run dev` immediately uses the 433 installed Kenney CC0 PNGs.
2. **Remove Literal Example Anchoring in `buildContentPrompt`:** Replace fixed numeric JSON examples in `prompts.ts` with schema ranges + theme-varied guidance so `Qwen3.5-4B` generates distinct speeds, gravity, counts, and colors per prompt.
3. **Make `art-ui-agent.ts` Asset Requests Genre- & Entity-Aware:** Request genre-appropriate asset slots and prompt-derived tags (e.g., `crystal`, `bat`, `slime`, `ocean`) so Kenney catalog search picks matching sprites instead of generic defaults, and enable multi-frame Kenney/Pixelorama spritesheets for `player` animations.
4. **Expand `PlatformerParams` & `platformer-logic.ts`:** Support configurable objective types (coins vs. key crystals), multiple enemy archetypes (ground patrol vs. flying sine-wave), and themed hazards.
5. **Calibrate QA `visualScore`:** Penalize `procedural-svg` fallback vs. real sprite/tileset packs so `qualityScore` honestly reflects visual polish.

