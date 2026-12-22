# Progress Log

## Phase 2.6 — Final 2D Production Readiness & End-to-End QA (Done)
- **What is done:**
  - **Strict LLM Provider Configuration (`apps/server/src/job-runner.ts`, `packages/llm/src/errors.ts`):** Removed silent fallback to `MockProvider` when `LLM_PROVIDER=openai` has no `LLM_MAIN_URL`; added `LLM_NOT_CONFIGURED` error code and unit test coverage in `apps/server/src/app.test.ts`.
  - **3-Viewport Playwright QA & Platformer Bot (`packages/qa/src/browser-gate.ts`, `packages/qa/src/bots/platformer.ts`):** Added `runPlatformerBot` (verifying movement, jump, pause/resume, and results transition), `.webp`/`.tmj` MIME types, and expanded `runBrowserSmokeGate` to test mobile portrait (`390x844`), mobile landscape (`844x390`), and desktop (`1280x720`).
  - **Self-Contained ZIP Exports (`packages/adapters/src/index.ts`):** Fixed `exportGame()` to include `manifest.json` and recursively package `assets/` alongside root build files so exported `web`/`itch.io` ZIPs run standalone with zero 404s.
  - **Documentation (`README.md`, `docs/PROGRESS.md`):** Documented the 12-stage pipeline, 5-agent flow, verified vs optional asset adapters, and 3-viewport Playwright QA.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test` — all 17 test files (107 tests) pass with 0 errors.
  - Live Unsloth (`http://localhost:8888/v1`, `unsloth/Qwen3.5-4B-GGUF`) + Playwright 3-viewport QA + standalone unzipped ZIP verification passed for 3 distinct 2D games:
    1. `Jungle Slime Hunter` (`platformer`, `cartoon`) — 28.2s, 8/8 QA gates, 0 console/page errors across `1280x720`, `390x844`, `844x390`.
    2. `Neon Void Weave` (`dodge`, `futuristic`) — 26.1s, 8/8 QA gates, 0 console/page errors across all 3 viewports.
    3. `Ocean Trivia Dive` (`quiz`, `cartoon`) — 44.2s, 8/8 QA gates, 0 console/page errors across all 3 viewports.
- **Adapter & Hardware Status:**
  - **Verified & Active:** Local Unsloth (`unsloth/Qwen3.5-4B-GGUF`), Kenney (`New Platformer Pack (1.1)`, 433 CC0 PNGs), Tiled (`.tmj`), Pixelorama (spritesheet + JSON), Procedural SVG/WebAudio fallbacks.
  - **Optional / Not Installed:** ComfyUI (`http://127.0.0.1:8188`, not running/installed locally).

## feat/16-ui-product-polish (Done)
- **What is done:**
  - **Modular CSS Design System (`apps/web/src/styles/`):** Split monolithic CSS into `tokens.css`, `base.css`, `layout.css`, `components.css`, and `pages.css` with Dark/Light/System theme switching, Comfortable/Compact density, Reduced Motion support, WCAG AA contrast, and zero external CDN dependencies. Added SVG favicon (`public/favicon.svg`) and `site.webmanifest`.
  - **Shared UI Primitives (`apps/web/src/components/ui/`):** Built typed `Button`, `IconButton`, `CopyButton`, `StatusPill` (human-readable status mapping), `Modal`, `ConfirmDialog`, roving-tabindex `Tabs`, `ToastProvider`/`useToast`, `Skeleton`, `EmptyState`, `ProgressBar`, `Switch`, `SegmentedControl`, `Kbd`, `ScoreRing`, and inline SVG icon + `MechanicArt` library.
  - **Upgraded App Shell (`StudioLayout`, `Sidebar`, `TopBar`, `ModelStatusBar`, `CommandPalette`, `ShortcutsModal`, `ErrorBoundary`, `NotFoundPage`):** Replaced the tall Model Status banner with a compact TopBar status pill + clickable diagnostic popover; added `Ctrl/Cmd+K` Command Palette, global keyboard shortcuts (`N`, `G+P`, `G+H`, `G+S`, `?`), sidebar recent projects list & workspace menu, footer, ErrorBoundary, and 404 route.
  - **Public Landing Page (`/`) & Upgraded Create Studio (`/create`):** Built a full product landing page (`LandingPage`) with hero, 4-step workflow, capabilities grid, live starter templates showcase, 8-platform strip, FAQ accordion, and CTAs; upgraded `/create` with non-clipping two-column grid, character meter, `Ctrl/Cmd+Enter` submit, "Inspire me", collapsible config groups with mechanic cards and visual art palette swatches, illustrated template cards with preview modal & filters, and dismissible offline-LLM banner.
  - **Projects Library (`/projects`) & Modular Project Studio (`/projects/:id`):** Upgraded `ProjectCard` & `ProjectsPage` with mechanic artwork covers, human-readable status pills, relative timestamps, status filter chips, persisted Grid/List view, and Load More pagination. Refactored the 1,085-line `ProjectDetailPage` into `useJobStream`, `PreviewPanel` (Phone/Desktop device frames + fullscreen modal), auto-collapsing `PipelineMonitor`, circular-gauge `QualitySummary`, visual `AssetPreview` cards, and 7 modular tab components (`RefineTab`, `SpecTab` with line-numbered code gutter, `TestsTab` with screenshot lightbox, `ReviewTab` with Approve confirmation, `VersionsTab` with diff modal & Restore confirmation, `PublishTab` with readiness checklist, `StatsTab` with area chart & include-preview toggle).
  - **Settings (`/settings`):** Left sub-navigation (`General`, `AI Models`, `Image Generation`, `3D Engine (3A)`, `Quality & Browser QA`, `Appearance`, `Keyboard Shortcuts`, `About`), diagnostic cards with copyable endpoints & fix guides, and persisted appearance preferences.
  - **Direct Local LLM & API Key Configuration (`apps/server`, `apps/web`):** Added `llm-settings.ts` (persisted local overlay in `data/llm-config.json` with secret redaction), `JobRunner.updateRouter()` hot-swap, and Zod-validated `POST /api/settings/llm/test`, `PUT /api/settings/llm`, and `DELETE /api/settings/llm` endpoints. Reformed the `ModelStatusBar` popover and `Settings → AI Models` with `LlmConnectionForm` (quick presets for Unsloth/Ollama/llama.cpp/Mock, Endpoint URL, Bearer API key with Show/Hide toggle, auto-detected model chips, live Test, Save & Connect without restart).
- **How to test:**
  - `npm run typecheck && npm run lint && npm test && npm run build` (11 test files, including backend LLM settings persistence/redaction tests, GameFactory-3A tests, and frontend UI unit tests).
  - Live browser verification on `/` (Landing), `/create`, `/projects`, `/settings`, Command Palette, Model Status popover, and Dark/Light theme toggle.
- **Known gaps:**
  - Live Unsloth endpoint (`localhost:8888/v1`) returned 401 during verification; starter templates and full Creator Studio UI verified against running Fastify API (`:8787`) and Vite (`:5174`).

## feat/game-quality-upgrade (Done)
- **What is done:**
  - **Game Director Concept Card (`packages/llm`, `packages/agents`):** Extended `buildPlanPrompt` and `DirectorPlan` with structured `coreLoop`, `controls`, `progression`, and `replayability` persisted on the `director` step.
  - **Genre-Specific Game Kits (`packages/gdl`):** Added `arcade-racing.json` (`Neon Highway Turbo`), `survival-action.json` (`Meteor Swarm Survival`), and `tower-challenge.json` (`Sky Fortress Tower`) templates (11 total templates), all validated against GDL 1.0.
  - **6-Dimension Gate 24/30 QA Rubric (`packages/qa`):** Added `progressionScore`, `platformReadinessScore`, and `rubric24of30` (`total / 30`, `minDimension`, `passed24of30`) enforcing `>= 24/30` with no dimension `< 3`.
  - **Publishing Adapters (`packages/adapters`):** Added `gamedistribution` and `gamesnacks` submission-kit adapters (10 total export targets) with `SUBMISSION_CHECKLIST.md` and `platform.js` shims.
  - **Measure & Learn KPI Engine (`apps/server`, `apps/web`):** Added `liveScore` (0–100) and `decision` (`scale` | `improve` | `stop` | `insufficient_data`) in `getProjectStats()`, plus `GET /api/analytics/insights` and `Gate X/30` display in `QualitySummary`.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e && npm run doctor` (11 test files, 74 tests pass; all 10 ZIP targets exported).
  - Live Unsloth (`unsloth/Qwen3.5-4B-GGUF`) + Playwright Chrome verified both 2D (`Neon Weave Racer`, `30/30` rubric, `gamedistribution` + `gamesnacks` ZIPs) and 3D (`Crystal Forest Explorer`, 4 `GameFactory-3A` GLBs, `100/100` QA).
- **Known gaps:**
  - Heavyweight local GPU asset models (`FLUX.2-klein-4B`, `TRELLIS.2`, `UniRig`, `ACE-Step`, `MOSS-SoundEffect`, `Qwen3-VL`) are not installed on this 6 GB VRAM machine; `code_asset` GLB, procedural SVG, and WebAudio fallbacks remain active.

## feat/gamefactory-3a-integration (Done)
- **What is done:**
  - **Upstream `OpenDCAI/GameFactory-3A` Submodule (`vendor/gamefactory-3a`, Apache 2.0):** Pinned as a Git submodule and audited for Python/CUDA/VRAM requirements on Windows 11 + RTX 3050 (6 GB VRAM).
  - **Integration Package (`packages/gamefactory-3a`):** Created `@ai-game-factory/gamefactory-3a` with `GameFactory3AAdapter`, `CapabilityRegistry`, `GenerationPlanner` (theme-aware `fantasy_forest`, `futuristic_cyber`, `cartoon_island`), `validateGlbFile`, and a controlled `spawn(..., { shell: false })` Python worker (`python/worker.py`) invoking upstream `operators/gen_3d_object/funcs/code_asset.py` (`build_code_asset`) and `models/common/glb_writer.py`.
  - **GDL, Compiler & Three.js Runtime (`packages/gdl`, `packages/compiler`, `packages/runtime`):** Added `format: 'glb'` and `biome` schema support; compiled `data:model/gltf-binary;base64,...` assets to `assets/3d/*.glb` in `manifest.json`; upgraded `startPrototype3D` to load real GLB meshes via `GLTFLoader` with third-person follow camera, drag/Q/E yaw, WASD/touch D-pad, jumping, patrolling enemies, particle bursts, and WebAudio SFX/music.
  - **Pipeline, Server, QA & UI (`packages/agents`, `packages/qa`, `apps/server`, `apps/web`):** Wired 3D GLB generation into the `prototype3d` pipeline (leaving 2D Phaser games untouched), added `prototype3d` Playwright smoke-test execution, exposed `gameFactory3A` capabilities in `GET /api/doctor` and Settings, and surfaced `glbCount` / `themeBiome` in `PipelineMonitor`.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e && npm run doctor` (11 test files, 74 tests pass).
  - Live Unsloth (`unsloth/Qwen3.5-4B-GGUF`) + `GameFactory-3A` + Playwright 3D proof game (`Crystal Forest Explorer`): generated 4 validated GLBs (`hero-3d.glb`, `collectible-3d.glb`, `enemy-3d.glb`, `env-prop-3d.glb`), scored `100/100` across Technical/Visual/Gameplay QA, passed mobile + desktop Playwright checks, and exported `itch.io` ZIP.
- **Known gaps:**
  - Heavyweight GPU pipelines (`TRELLIS.2`, `HunyuanWorld-Mirror`/`WorldPlay`, `Puppeteer`/`MoMask`, `Qwen3-TTS`/`Woosh-DFlow`) require >=16 GB VRAM or PyTorch CUDA + Blender `bpy` and are reported honestly as `requires_hardware` / `requires_installation` on this 6 GB RTX 3050.

## feat/premium-studio-ui (Done)
- **What is done:**
  - **Studio Design System (`apps/web/index.html`, `apps/web/src/styles.css`):** Deep charcoal (`#090b0f`), dark graphite (`#11141a` / `#171b23`), warm electric amber/orange (`#f59e0b` / `#ea580c`) design tokens with Dark (default) and Light theme switching persisted in `localStorage`.
  - **Studio Application Shell (`StudioLayout`, `Sidebar`, `TopBar`, `ModelStatusBar`):** Collapsible left sidebar with studio brand mark and mobile drawer, sticky top bar with workspace breadcrumbs, server status pill, theme switcher, and persistent LLM connectivity bar.
  - **Create Game Studio (`CreatePage`, `PromptWorkspace`, `GameConfigPanel`, `TemplateGallery`):** Hero prompt editor ("What are we creating today?"), segmented controls (`2D Phaser` / `3D Prototype`, `Easy` / `Medium` / `Hard`, `English` / `Hindi` / `Both`), custom toggle switches, and visual starter template cards.
  - **Projects Library & Project Studio (`ProjectsPage`, `ProjectCard`, `ProjectDetailPage`, `PipelineMonitor`, `QualitySummary`, `AssetPreview`):** Search/filter/sort + Grid/List game library; split-pane Project Studio with prominent Live Preview, real-time 12-stage production progress bar, 3-axis QA summary, and asset/commercial-rights previews.
  - **Settings & Diagnostics (`SettingsPage`, `SettingsSection`):** Organized into General, AI Model Configuration, Image Generation (with FLUX/procedural fallback status), and Environment Diagnostics.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e` (10 test files, 72 tests pass + MockProvider E2E).
  - Playwright browser verification in both **Light** (`#F3F4F6` / `#FFFFFF` / `#172033` / `#D97706`) and **Dark** (`#090b0f` / `#11151c` / `#f59e0b`) modes across `1920x1080`, `1440x900`, `1366x768`, and `390x844` on `/`, `/projects`, `/projects/:id`, and `/settings`, with `0` horizontal overflow.
- **Known gaps:**
  - Live Unsloth/FLUX services were offline during this UI pass; `MockProvider` + full server APIs were verified end-to-end.

## feat/15-professional-game-quality (Done)
- **What is done:**
  - **Asset Pipeline & Validation (`packages/agents`, `packages/gdl`, `packages/compiler`):** Added `asset-validator.ts` (`validateAssetEntry`, `validateAssetBatch` checking SVG/PNG/WebP headers, dimensions, and spritesheet frame config), expanded `procedural-svg.ts` to 6 assets including a 2-frame `hero-spritesheet`, upgraded `flux-provider.ts` to support FLUX across all 5 visual asset slots (`backdrop`, `hero-sprite`, `collectible-sprite`, `obstacle-sprite`, `ui-badge`) with per-slot validation & procedural fallback, and updated `compiler` to write `.svg`, `.png`, and `.webp` static assets.
  - **Specialist Agents (`packages/agents`):** Upgraded `ArtAndUIPolishAgent` (multi-slot FLUX/SVG + validation), `AudioAndAnimationAgent` (structured audio asset format/status), and `GameplayPolishAgent` (difficulty tuning across `quiz`, `dodge`, `stack`, `match`, `guess`, `prototype3d`).
  - **Phaser 3 Visual, Audio & Gameplay Polish (`packages/runtime`):** Added `shakeScreen`, `getArtStyleRadius`, `gf_asset_backdrop` layered rendering, `drawBeveledButton`, `drawStyledPanel`, `burstParticles`, and `fadeSceneTransition` across `MenuScene`, `ResultsScene`, `quiz-mechanic`, `match-mechanic`, `dodge-mechanic`, `stack-mechanic` (3D-beveled blocks, PERFECT bursts, miss shake), and `guess-mechanic`.
  - **Playwright Visual, Asset & Layout QA (`packages/qa`):** Added broken-asset-reference and spritesheet checks to `asset_availability`, added horizontal overflow & canvas bounds checks at `390x844` and `1280x720` in `browser-gate.ts`, plus `technicalScore`, `visualScore`, `gameplayScore`, `repairHints[]`, and `screenshots[]` (`menu.png`, `play.png`, `results.png`).
  - **Creator UI (`apps/web`, `apps/server`):** Exposed art style, asset count & fallback/failure counts, audio/music/animation status, 3-axis QA scores, SVG previews, and Playwright screenshots in `ProjectDetailPage` & `SettingsPage`.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e` (10 test files, 72 tests pass + MockProvider E2E).
  - Playwright Chrome visual verification passed across 3 distinct 2D games (`dodge-futuristic`, `stack-cartoon`, `match-fantasy`), all scoring `100/100` with `menu.png`/`play.png`/`results.png` inspected.
- **Known gaps:**
  - Live Unsloth (`http://localhost:8888/v1`) and external `FLUX.2-klein-4B` image servers were offline during this verification run, so live LLM/FLUX calls could not be re-run in this pass; `MockProvider` + procedural SVG fallback are verified.
  - `npm ci` without `--ignore-scripts` cannot rebuild `better-sqlite3` on Node `v26.13.0` without Visual Studio "Desktop development with C++" (or Node 20/22 LTS prebuilts); `npm ci --ignore-scripts` + existing binary passed all server SQLite tests.

## fix/game-director-pipeline-hang (Done)
- **Root causes fixed:**
  1. `packages/llm/src/prompts.ts` & `openai-provider.ts`: Increased `maxTokens` (`plan: 1200`, `theme: 900`, `content: 2400`, `review/distribution: 1000`) so `Qwen3.5-4B-GGUF` thinking blocks (`<think>...</think>`) don't truncate mid-output, and bounded per-attempt timeout to `<= 120_000ms`.
  2. `packages/gdl/src/normalize.ts`: Stripped unknown extra properties from `mechanic.params`, `theme.palette`, and `content.questions[]` so 4B model extra fields no longer fail Ajv `additionalProperties: false` in `assemble`.
  3. `apps/server/src/routes/factory-routes.ts` & `apps/web/src/pages/ProjectDetailPage.tsx`: Added `15s` SSE `: keepalive` heartbeats and automatic exponential-backoff SSE reconnection + `5s` safety polling while jobs are active, eliminating permanent `"Backend stream disconnected"` freezes.
  4. `packages/agents/src/title.ts`, `pipeline.ts`, & `factory-routes.ts`: Added `extractFallbackTitle(prompt)` so initial project names and long LLM title echoes become concise Title Case titles instead of raw truncated prompts.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e` (68 tests pass).
  - Live Unsloth E2E (`unsloth/Qwen3.5-4B-GGUF` at `http://localhost:8888/v1`): all 12 stages completed on attempt 1 in 34s (`Solar System Quiz`, QA score `95/100`).

## feat/14-v1-game-polish (Done)
- **What is done:**
  - **GDL 1.0 Extensions (`packages/gdl`):** Added `artStyle`, `backgroundStyle`, `animations`, `audio.music`, `sfxVolume`, `gameType` (`2d` | `3d-prototype`), `assets` provenance array, and `prototype3d` starter template (`templates/prototype3d.json`, 8 templates total).
  - **Three Specialist Agents (`packages/agents`):** Implemented `ArtAndUIPolishAgent`, `AudioAndAnimationAgent`, and `GameplayPolishAgent` integrated into the 12-stage pipeline with `agentName` & `assetCount` step metadata.
  - **Phaser 2D Polish + Basic 3D (`packages/runtime`):** Added procedural layered backgrounds (`gradient`, `starfield`, `grid`, `waves`, `particles`), idle/score-popup tweens, procedural WebAudio looping music sequencer with autoplay unlock & single-track guard, and Three.js `startPrototype3D` (`dist/runtime.js` 2,008 kB).
  - **Asset Registry, Quality Score & Readiness (`packages/qa`, `packages/adapters`, `apps/server`):** Added `002_assets.sql` migration, `GET /api/projects/:id/assets`, `GET /api/projects/:id/readiness`, `asset_availability` & `audio_animation_check` gates, real `qualityScore` (0–100) + `publishReadiness`, and `checkPublishReadiness()`.
  - **Creator UI (`apps/web`):** Upgraded Create page with title, 2D/3D toggle, art style, difficulty, and audio/animation/visual toggles; updated Tests & Publish tabs with quality score, readiness badge, and asset commercial-rights table.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e`
- **Known gaps:**
  - External FLUX.2 Klein 4B, BiRefNet, ACE-Step 1.5, MOSS-SoundEffect, and FFmpeg are optional HTTP/CLI adapters not installed locally; procedural WebAudio/Canvas/SVG fallbacks are active and verified.
  - Playwright Chromium browser smoke test remains `WARN` / skipped while `QA_BROWSER=off`.

## feature/game-generation-observability (Done)
- **What is done:**
  - **Root cause fix for blank game preview:** Added `allow-same-origin` to `<iframe sandbox="allow-scripts allow-same-origin">` (safe because games run on separate origin `GAMES_PORT=8788`), added `Access-Control-Allow-Origin: *` on `/play/:projectId/:versionNumber/*`, and added runtime error capture + `gf:error` `postMessage` reporting inside compiled `index.html` and `ProjectDetailPage.tsx`.
  - **Persistent Model Connectivity Status:** Added `providerLabel`, `endpoint`, and `checkedAt` to `GET /api/doctor` (never exposing API keys) and built `ModelStatusBar` in `apps/web` with Connected/Disconnected/Checking status, provider/model/endpoint display, last check time, error reason, and manual + 30s auto-refresh.
  - **Live 12-Stage Pipeline Monitoring:** Fixed `JobRunner` to mark the active `job_steps` row as `failed` with structured error categories (`LLM_TIMEOUT`, `LLM_UNAUTHORIZED`, `LLM_UNREACHABLE`, `VALIDATION_ERROR`, etc.) and emit SSE step updates; updated `GET /api/projects/:id` to return `latestJobSteps` so progress persists across browser refreshes; built `PipelineMonitor` showing all 12 stages, durations, attempts, cancel/retry, and SSE reconnection status.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run e2e` (9 test files, 67 tests pass).
  - Live Unsloth E2E against `http://localhost:8888/v1` (`unsloth/Qwen3.5-4B-GGUF`) completed all 12 stages (including 3-attempt `assemble` repair loop), compiled `Planetary Explorer Quiz` (10 questions), passed QA, served `/play/:id/1/`, and exported ZIPs.
- **Known gaps:**
  - Playwright Chromium browser smoke test remains `WARN` / skipped while `QA_BROWSER=off` and Chromium is not installed.

## feat/13-hardening-team (Done)
- **What is done:**
  - Security & Reliability: Fastify `bodyLimit` (1 MB), per-IP rate limiting (`IpRateLimiter`) on `/api/projects`, `/api/projects/:id/revise`, and `/api/events`, `scripts/backup.mjs` (`npm run backup`), `scripts/cleanup-builds.mjs` (`npm run cleanup:builds`).
  - E2E: `scripts/e2e.mjs` (`npm run e2e`) and `scripts/e2e-browser.mjs` (`npm run e2e:browser`).
  - Team Docs: `docs/TEAM_GUIDE.md`, `docs/MODELS.md`, `docs/ARCHITECTURE.md` (with Mermaid diagram), `docs/ROADMAP.md`.
  - Root `package.json`: ordered workspaces (`packages/*` before `apps/*`) so `npm run build` always builds libraries before apps.
- **How to test:**
  - `npm run build && npm run typecheck && npm run lint && npm test && npm run doctor && npm run e2e`
  - All 65 tests across 9 test files pass, `doctor` passes, and `e2e` passes all 8 export ZIP targets.
- **Known gaps:**
  - Real local LLM run (Qwen3.5 / Phi-4-mini via Unsloth, Ollama, or llama.cpp) and optional Playwright Chromium browser smoke test (`QA_BROWSER=on`) were not executed in this offline/headless environment.

## feat/12-analytics (Done)
- **What is done:**
  - `apps/server`: Added `POST /api/events` (size-capped, Zod-validated batch of 1..50 anonymous events, ignores unknown versions, CORS allows `GAMES_PORT` origin) and `GET /api/projects/:id/stats` (plays, completions, completion/replay/pause rates, average duration & score, platform/locale/device breakdown, daily series, rule-based insights, excluding `platform=preview` by default).
  - `apps/web`: Implemented Stats tab with metric counters, SVG sparkline, and rule-based insights.
- **How to test:**
  - `npm test -w apps/server` (includes seeded-event analytics & preview-exclusion assertions).
- **Known gaps:**
  - None for v1 analytics.

## feat/11-publishing (Done)
- **What is done:**
  - `packages/adapters`: Pure-JS ZIP export (`jszip`) for all 8 targets (`portal`, `web`, `itch.io`, `telegram` with `ready()`/`expand()`/`BOTFATHER_SETUP.md`, `discord` scaffold-only, `crazygames`/`poki`/`youtube-playables` submission kits), plus `rightsCheck()` with Poki exclusivity warning.
  - `apps/server`: `GET /api/export-targets`, `POST /api/projects/:id/versions/:n/exports` (blocked without human approval & non-failing QA unless override reason given), `GET /api/projects/:id/versions/:n/exports`, path-traversal-safe `GET /api/exports/:id/download`, and `GET /portal` public listing page.
  - `apps/web`: Full Publish tab with target cards, status badges, rights notes confirmation, export & download links, deploy instructions, and copy share link.
- **How to test:**
  - `npm test -w packages/adapters && npm test -w apps/server` (2 adapter tests + 8 server tests).
- **Known gaps:**
  - Analytics & Stats tab will be added in branch 12.

## feat/10-mechanics-dodge-stack-draw (Done)
- **What is done:**
  - `packages/runtime`: Implemented `dodge` (`dodge-logic.ts`, `dodge-mechanic.ts`), `stack` (`stack-logic.ts`, `stack-mechanic.ts`), and `draw` (`draw-logic.ts`, `draw-mechanic.ts` solo sketch challenge — no AI judging or multiplayer in v1), all with `__GAME_TEST__` hooks.
  - `packages/qa`: Added `dodge`, `stack`, `draw` bots and verified all 6 starter templates pass QA gates.
  - `apps/server` & `docs/mechanics.md`: All 6 mechanics marked `ready` and documented.
- **How to test:**
  - `npm test -w packages/runtime && npm test -w packages/qa` (8 runtime tests + 3 QA tests).
- **Known gaps:**
  - `draw` is solo sketch mode in v1 (no AI judging or multiplayer).

## feat/09-mechanics-guess-match (Done)
- **What is done:**
  - `packages/runtime`: Pure logic (`guess-logic.ts`, `match-logic.ts`) + Phaser mechanics (`guess-mechanic.ts`, `match-mechanic.ts`) with `__GAME_TEST__` hooks.
  - `packages/qa`: Added `guess` and `match` QA bots + template gate verification.
  - `apps/server`: Marked `guess` and `match` as `ready` in `/api/mechanics`.
  - `docs/mechanics.md`: Documented all 6 mechanics and their GDL schemas.
- **How to test:**
  - `npm test -w packages/runtime && npm test -w packages/qa` (7 runtime tests + 3 QA tests).
- **Known gaps:**
  - `dodge`, `stack`, `draw` mechanics will be implemented in branch 10.

## feat/08-web-ui (Done — Core Loop Milestone)
- **What is done:**
  - `apps/web`: Full creator workspace with Create page (`/` with prompt textarea, 5 example chips, mechanic & language options, template cards), Project Detail page (`/projects/:id` with SSE live timeline, retry/template fallback, sandboxed `<iframe sandbox="allow-scripts">` preview with Phone/Desktop toggle & reload, and tabs for Refine, Spec JSON editor with live validation, Tests/QA gates, Review/Approve, Versions diff/restore, plus Publish & Stats placeholders), Projects list (`/projects`), and Settings (`/settings` with `/api/doctor` diagnostics & `X-User` display name).
- **How to test:**
  - `npm test -w apps/web` (3 Vitest + Testing Library tests).
  - Full mock-provider flow verified end-to-end via API/SSE tests (~1.5s per 12-step job with `MockProvider`). Real local model run (Unsloth/Ollama/llama.cpp) awaits a running local GPU model server.
- **Known gaps:**
  - Publish tab and Stats tab are placeholders until branches 11 and 12.

## feat/07-pipeline-api (Done)
- **What is done:**
  - `packages/agents`: 12-step typed pipeline (`moderate_prompt`, `director`, `content`, `theme`, `translate`, `assemble` with 3-attempt repair loop, `save_version`, `compile`, `qa_gates`, `review`, `distribution_copy`, `done`), plus `runRevisePipeline` and template fast-path.
  - `apps/server`: Persisted `JobRunner` (marks interrupted jobs on restart, supports `cancel` & `retry`, `EventEmitter` for SSE), `SqlitePipelineRepository`, and full `/api/*` REST + SSE routes (`/api/projects`, `/api/projects/:id`, `/versions/:n/spec`, `/revise`, `/rebuild`, `/review`, `/jobs/:id`, `/jobs/:id/events`, `/templates`, `/mechanics`, `/doctor`).
- **How to test:**
  - `npm test -w packages/agents && npm test -w apps/server` (4 agent tests + 8 server tests including full 12-step MockProvider run, repair loop, SSE, revise, manual PATCH, and approve).
- **Known gaps:**
  - `POST /api/projects/:id/versions/:n/exports` and `POST /api/events` will be added in branches 11 and 12.

## feat/06-qa-gates (Done)
- **What is done:**
  - `packages/qa`: `runGates(buildDir, spec, opts)` running 5 gates: `spec_validation`, `semantic_checks`, `bundle_integrity` (SHA-256 manifest verification, size budget, zero external URLs), `content_safety` (`packages/qa/data/blocklist.json` English + Hindi/Hinglish + email/phone PII), and optional `browser_smoke` (Playwright Chromium + `runQuizBot` via `window.__GAME_TEST__`, skipping cleanly when `QA_BROWSER=off` or Chromium is missing).
  - `scripts/qa.mjs` (`npm run qa -- <buildDir>`) CLI saving reports to `data/qa/`.
- **How to test:**
  - `npm test -w packages/qa` (2 tests covering known-good build, broken `answerIndex`, external URL injection, unsafe content/PII, and browser gate skip).
- **Known gaps:**
  - Bots for `guess`, `match`, `dodge`, `stack`, `draw` will be added alongside their mechanics in branches 09 and 10.

## feat/05-llm-gateway (Done)
- **What is done:**
  - `packages/llm`: `LLMProvider` interface, `OpenAICompatibleProvider` (AbortController timeout, typed errors `Unreachable`/`Unauthorized` with Unsloth hint/`ModelNotFound`/`Timeout`/`BadResponse`, `listModels()`), `MockProvider` (deterministic keyword-driven fixtures + `MOCK_FAIL_FIRST_N`).
  - `LLMRouter.callJSON()`: strips `<think>` tags and markdown fences, extracts balanced JSON, repairs trailing commas/quotes, retries with exact validation issues at lower temperature, enforces `LLM_CONCURRENCY` via `Semaphore`, and emits `AgentRunRecord` callbacks.
  - `scripts/eval-llm.mjs` (`npm run eval:llm`) running 10 fixed prompts and saving reports to `data/eval/`.
- **How to test:**
  - `npm test -w packages/llm` (4 tests) and `npm run eval:llm -- --mock`.
- **Known gaps:**
  - Real local model evaluation (Qwen3.5 4B vs 9B) will be run when a local model server is active.

## feat/04-compiler (Done)
- **What is done:**
  - `packages/compiler`: Deterministic `compile(spec, opts)` that normalizes & validates GDL, generates self-contained `index.html` (CSP meta, SVG emoji favicon, OG tags, zero external URLs), copies `runtime.js`, writes canonical `game.json`, `runtime-config.json`, and `manifest.json` (SHA-256 per file, deterministic hash), and enforces 3 MB warn / 6 MB max size budget.
  - `apps/server`: Added `SqliteBuildRepository`, `POST /api/projects/:id/versions/:n/build`, and `/play/:projectId/:versionNumber/*` on `GAMES_PORT` with CSP, `X-Content-Type-Options: nosniff`, and path-traversal protection.
- **How to test:**
  - `npm test -w packages/compiler && npm test -w apps/server` (3 compiler tests + 7 server tests pass).
- **Known gaps:**
  - None for compiler & static serving.

## feat/03-runtime (Done)
- **What is done:**
  - `packages/runtime`: Phaser 3 + Vite IIFE bundle (`dist/runtime.js`, ~1.5 MB / 347 KB gzip) exposing `window.GameFactory.start({ spec, container, analyticsUrl?, versionId?, platform? })`.
  - Pure unit-testable core modules (`storage`, `i18n` with EN+HI, `events`, `platform`, `input`, `audio` WebAudio procedural SFX, `scoring`, `quiz-logic`).
  - Thin Phaser scenes (`BootScene`, `MenuScene`, `PlayScene`, `ResultsScene`), responsive `360x640` scale-to-fit, pause overlay (button, Esc/P, tab visibility auto-pause), `?test=1` `window.__GAME_TEST__` hooks, and full `quiz` mechanic.
  - Dev harness at `packages/runtime/dev/index.html`.
- **How to test:**
  - `npm test -w packages/runtime` (5 tests covering event order, input mapping, storage fallback, i18n, scoring & quiz logic).
- **Known gaps:**
  - Mechanics `guess`, `match`, `dodge`, `stack`, `draw` will be added in branches 09 and 10.

## feat/02-gdl (Done)
- **What is done:**
  - `packages/gdl`: JSON Schema (Draft 2020-12) and matching TypeScript types for GDL 1.0 across all 6 mechanics (`quiz`, `guess`, `match`, `dodge`, `stack`, `draw`).
  - `validateSpec(spec)` using Ajv 2020 + `ajv-formats` plus semantic checks (unique ids, `answerIndex` bounds, option uniqueness & length <= 60, prompt length <= 200, `guess` answer in options, locale completeness, no empty strings, <= 200 KB).
  - `normalizeSpec(spec)`, `normalizeLocalized()`, and `mergePartialSpec(spec, partial)`.
  - 7 starter templates in `packages/gdl/templates/*.json` (one per mechanic + `quiz-indian-cities` in `en` + `hi`).
- **How to test:**
  - `npm test -w packages/gdl` (30 tests: all 7 templates, 26+ invalid fixtures, normalization, merge).
- **Known gaps:**
  - None for GDL 1.0.

## feat/01-foundation (Done)
- **What is done:**
  - Monorepo with npm workspaces (`apps/server`, `apps/web`, `packages/{gdl,runtime,compiler,llm,agents,qa,adapters}`), strict TypeScript (`tsconfig.base.json`), ESLint 9 (`no-explicit-any`), Prettier, Vitest, `.editorconfig`, `.nvmrc`.
  - `apps/server`: Fastify + TypeScript with `buildApp(config)` & `buildGamesApp(config)`, Zod-validated env config (`PORT=8787`, `GAMES_PORT=8788`), Pino logging, CORS, global `{ error: { code, message, details? } }` handler, `GET /api/health`, SQLite WAL connection + idempotent migration runner (`001_init.sql` with all 10 tables + immutability trigger), repository interfaces & SQLite implementations for `projects` and `versions`.
  - `apps/web`: Minimal responsive React + Vite + TypeScript app with `Create` (`/`), `Projects` (`/projects`), `Settings` (`/settings`), header `"AI Game Factory"`, and live `"Server: OK / unreachable"` indicator.
  - Cross-platform scripts: `scripts/setup.mjs`, `scripts/dev.mjs`, `scripts/doctor.mjs`.
  - Docker (`Dockerfile`, `docker-compose.yml`), CI (`.github/workflows/ci.yml`), PR template, `CONTRIBUTING.md`, `README.md`, `docs/FACTORY_CONTEXT.md`, `docs/DECISIONS.md`, `docs/TEAM_GUIDE.md`.
- **How to test:**
  - `npm run typecheck && npm run lint && npm test && npm run build && npm run doctor`
  - All 9 test files (14 tests) pass.
- **Known gaps:**
  - All `packages/*` are wired skeletons awaiting implementation in branches 02–11.
  - `Playwright Chromium` is not installed yet (warns in `doctor`, `QA_BROWSER=off`).

