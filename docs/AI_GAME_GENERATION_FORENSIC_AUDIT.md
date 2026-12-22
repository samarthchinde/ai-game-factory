# AI Game Factory — Forensic Audit: Why Generated Games Are Repetitive

**Date:** 2026-12-21  
**Branch:** `feat/asset-orchestrator-foundation` (`f886aa8`)  
**Mode:** Strictly Read-Only Forensic Audit (no source code, config, prompts, schemas, or Git history modified)

---

## 1. Executive Summary

The AI Game Factory **does** make real Unsloth (`unsloth/Qwen3.5-4B-GGUF`) LLM calls across 6 tasks (`plan`, `content`, `theme`, `audio_animation`, `review`, `distribution`), yet **unrelated 2D prompts repeatedly converge on the same playable game, layout, and artwork**.

Our forensic trace of **Jungle Adventure Platformer**, **Endless Runner**, and **Top-down Zombie Survival** (both historical `data/factory.db` records and a controlled live Unsloth trace) proves **why**:

1. **Closed 9-Mechanic Runtime (`packages/runtime/src/runtime-entry.ts:34-48`):** The factory has no endless-runner, top-down shooter, or survival engine. When `Director` receives those prompts, it forces them into `platformer` (or `tower-defense`). In our live trace, **all 3 distinct prompts became `mechanic: "platformer"`**.
2. **`pipeline.ts:265` Hardcodes `artStyle = 'casual'` When Unspecified:** `DirectorPlan` does not even output `artStyle`; `pipeline.ts` ignores `plan.themeDirection` and sets `forcedArtStyle = input.options?.artStyle ?? 'casual'`. All 3 traced games became `artStyle: "casual"`.
3. **Single Cartoon Kenney Pack Matches Everything `'casual'`/`'cartoon'`:** Because `artStyle` became `'casual'`, `KenneyCatalogAdapter` matched `New Platformer Pack (1.1)` (`artStyles: ['cartoon', 'casual']`) for **all 3 games**, assigning the **exact same 5 PNG SHA-256 hashes** (`7790af96` backdrop, `bebb5cb0` player, `7f642df5` grass platform, `4d1ec986` enemy, `db640946` prop) to a Jungle Platformer, a Neon Cyberpunk Endless Runner, and a Post-Apocalyptic Zombie Survival game.
4. **Fixed Single-Screen Level Generator (`platformer-level-gen.ts:175-240`):** Every `platformer` runs the same 4 hardcoded level archetypes (`ascending`, `valley`, `towers`, `gauntlet`) in a non-scrolling `800x450` / `640x360` arena. The LLM generates **zero** level geometry, custom mechanics, or entity behaviors—only numeric parameters.
5. **QA Blindness (`packages/qa/src/index.ts`):** QA gave **100/100 (`publishReadiness: "ready"`)** to *Neon Dash* (an "endless runner" using cartoon grass tiles) and *Neon Ruins: Zombie Survival* (a "top-down zombie survival" running as tower-defense) because QA checks schema validity, file hashes, and non-zero asset diversity—not semantic fidelity to the prompt.

---

## 2. Actual Current Architecture

```text
User Prompt (CreatePage.tsx -> POST /api/projects)
  |
  v
JobRunner (apps/server/src/job-runner.ts) -> runGenerationPipeline (packages/agents/src/pipeline.ts)
  |
  +--[1] moderate_prompt: checkTextSafety() [local regex/blocklist]
  +--[2] director: LLMRouter('plan') -> Unsloth Qwen3.5-4B -> picks 1 of 9 fixed 2D mechanics
  |      OVERRIDDEN: pipeline.ts:265 sets artStyle = options.artStyle ?? 'casual' (ignores themeDirection)
  +--[3] content: GameplayPolishAgent -> LLMRouter('content') -> outputs JSON params only (for action games)
  +--[4] theme (parallel):
  |      +-- ArtAndUIPolishAgent -> LLMRouter('theme') -> palette/font/emoji
  |      |                      -> AssetOrchestrator: pixelorama -> kenney -> comfyui -> procedural-svg
  |      +-- AudioAndAnimationAgent -> LLMRouter('audio_animation') -> AudioDesignSpec + AnimationDesignSpec
  +--[5] translate: skipped when locales.length <= 1
  +--[6] assemble: assembleSpecObject() + Ajv validateSpec() (max 3 repair loops)
  +--[7] save_version: SQLite versions + assets
  +--[8] compile: static bundle (index.html + prebuilt 2.19 MB runtime.js + game.json + assets/* + manifest.json)
  +--[9] qa_gates: 8 static + Playwright 3-viewport gates
  +--[10] review: LLMRouter('review') -> non-critical AI score/notes
  +--[11] distribution_copy: LLMRouter('distribution') -> listing metadata
  +--[12] done -> ready_for_review
```

---

## 3. Complete LLM Request / Response Trace

> **Historical DB Note:** `data/factory.db` `agent_runs` stores only `['id', 'job_id', 'task', 'provider', 'model', 'latency_ms', 'ok', 'error', 'prompt_chars', 'response_chars', 'created_at']`—historical raw prompts/responses are **not** persisted. To obtain verbatim evidence without altering repo code, we ran a read-only in-memory wrapper around `OpenAICompatibleProvider.prototype.chat` (`scratch/forensic-live-trace.mjs`, 19 live Unsloth calls).

### Controlled Live Trace Summary (`unsloth/Qwen3.5-4B-GGUF` @ `http://localhost:8888/v1`)

| Stage / Task | Jungle Adventure Platformer (*Crystal Jungle Explorer*) | Endless Runner (*Neon Drift Runner*) | Top-Down Zombie Survival (*Concrete Graveyard*) |
| --- | --- | --- | --- |
| **`plan`** (`buildPlanPrompt`) | `5,189 ms` -> `mechanic: "platformer"`, `themeDirection: "Adventure and Exploration..."` | `5,322 ms` -> `mechanic: "platformer"`, `themeDirection: "Cyberpunk futuristic neon city..."` | `5,275 ms` -> `mechanic: "platformer"`, `themeDirection: "Post-Apocalyptic Urban Survival..."` |
| **`content`** (`buildContentPrompt`) | `9,260 ms` -> `gravity: 1200, jumpForce: 520, moveSpeed: 240, collectibleType: "crystal"` | `7,840 ms` -> `gravity: 1200, jumpForce: 550, moveSpeed: 280, collectibleType: "orb"` | `11,103 ms` -> `gravity: 1200, jumpForce: 650, moveSpeed: 280` |
| **`theme`** (`buildThemePrompt`) | `2,810 ms` -> `#05d9e8 / #fca311 / #022c22`, `🌿` | `1,500 ms` -> `#00ffff / #ff00ff / #0a0a12`, `'Courier New'`, `🏎️` | `2,864 ms` -> `#3e2723 / #ffca28 / #1a1a1d`, `🏙️` |
| **`audio_animation`** (`buildAudioAnimationPrompt`) | `7,354 ms` -> `upbeat`, `128 BPM`, `forest`, `crisp_chiptune` | `5,724 ms` -> `upbeat`, `145 BPM`, `cyber_city`, `snappy_dash`, `neon_flash` | `7,716 ms` -> `musicGenre: "horror_ambient"` *(invalid enum -> clamped to `arcade`)*, `130 BPM` |
| **`review`** (`buildReviewPrompt`) | `8,915 ms` -> `score: 7` | `9,602 ms` -> `score: 7` | `6,195 ms` + `1,582 ms` (2 calls) -> `score: 7` |
| **`distribution`** | `3,445 ms` -> titleOptions/tags | `3,356 ms` -> titleOptions/tags | `3,944 ms` -> titleOptions/tags |
| **Final Compiled Mechanic & ArtStyle** | `platformer` / **`casual`** | `platformer` / **`casual`** | `platformer` / **`casual`** |

### Historical `data/factory.db` Comparison (Earlier Run with Explicit/Inferred Options)
- **Crystal Jungle Quest** (`2026-12-21T11:26:06Z`): `platformer`, 8 Kenney PNGs, QA `100/100 ready`.
- **Neon Dash** (`2026-12-21T11:28:28Z`, Endless Runner): `platformer`, **same Kenney grass/explorer/slime/bush PNGs**, QA `100/100 ready`.
- **Neon Ruins: Zombie Survival** (`2026-12-21T11:27:18Z`, Top-down Zombie Survival): `tower-defense`, Kenney trees/grass/tower PNGs, QA `100/100 ready`.

---

## 4. Agent-by-Agent Contribution Analysis

| Agent | What It Generates | Reaches `game.json`? | Consumed by Runtime? | Ignored / Overwritten |
| --- | --- | --- | --- | --- |
| **Director** (`pipeline.ts:256-346`) | `title`, `mechanic`, `themeDirection`, `coreLoop`, `controls`, `progression`, `replayability` | Yes | Only `title`, `mechanic`, `controls` (HUD hint), `coreLoop` (objectiveText) | `progression` & `replayability` only saved in `job_steps`; `themeDirection` does **not** set `artStyle` (`pipeline.ts:265` forces `'casual'`) |
| **Gameplay Polish** (`gameplay-polish-agent.ts:10-180`) | `params` (physics, counts, colors, `objectives`, `collectibleType`, `enemyArchetypes`) | Yes | Yes (for `platformer` physics, counts, objectives, `ground_patrol`/`flying`) | `combatEnabled` often `false` unless prompt matches regex; no mechanic exists for scrolling runner or top-down waves |
| **Art & UI** (`art-ui-agent.ts:95-299`) | `palette`, `fontFamily`, `emoji`, `assets[]` | Yes | `palette`, `fontFamily`, `emoji`, plus `backdrop`, `player`, `platform`, `collectible`, `enemy`, `secondary_enemy`, `prop` | **`structure`, `hazard`, `goal` PNGs are loaded in `BootScene` but NEVER rendered in `platformer-mechanic.ts`!** (`spikes` are red triangles; `goal` is a circle) |
| **Audio & Animation** (`audio-animation-agent.ts`) | `AudioDesignSpec` + `AnimationDesignSpec` | Yes | `tempoBpm`, `sfxStyle`, `pitchShift`, `idleStyle`, `moveStyle`, `jumpSquash` | **`ambientSoundscape`, `eventCues`, `collectFeedback`, `enemyMotion`, `transitionStyle` are NOT consumed** (`audio.ts`, `character-anim.ts`) |
| **Review & Distribution** | `score`, `strengths`, `listing.json` | DB / ZIP only | No (metadata only) | N/A |

---

## 5. Hardcoded Logic and Template Inventory

1. **Mechanic Registry (`packages/runtime/src/runtime-entry.ts:34-48`):** Only 9 2D mechanics exist (`quiz`, `guess`, `match`, `dodge`, `race`, `stack`, `draw`, `platformer`, `tower-defense`). Any other genre must collapse into one of these.
2. **Default `artStyle = 'casual'` (`packages/agents/src/pipeline.ts:265`):** `const forcedArtStyle = input.options?.artStyle ?? 'casual';` overrides theme individuality whenever the user leaves Art Style on default.
3. **Platformer Level Archetypes (`packages/runtime/src/core/platformer-level-gen.ts:144-225`):** Hardcodes 4 single-screen layouts (`ascending`, `valley`, `towers`, `gauntlet`), `groundY = height - 42`, and `platformCount <= 7`.
4. **Hardcoded Graphics in `platformer-mechanic.ts:227-260`:** Spikes are always `0xf43f5e` triangles; checkpoint is always a `0xf59e0b`/`0x22c55e` flag; exit goal is always a circle (`gf_asset_hazard`, `gf_asset_structure`, `gf_asset_goal` unused).
5. **Prebuilt Runtime (`packages/runtime/dist/runtime.js`, 2.19 MB):** Identical JS bundle copied into every compiled game (`packages/compiler/src/index.ts`).

---

## 6. Runtime and GDL Limitations

- **GDL (`packages/gdl/src/schema.ts`):** Declarative parameter schema—cannot describe custom entities (traffic lanes, zombies, weapon upgrades, camera scrolling, top-down movement), custom level layouts, or multi-stage boss fights.
- **Runtime (`packages/runtime/src/scenes/`):** Fixed 4-scene loop (`BootScene` -> `MenuScene` -> `PlayScene` -> `ResultsScene`) with fixed `360x640` / `640x360` logical resolution and no camera scrolling.

---

## 7. Asset-Generation Integration Status

| Integration | Actual Status | Runtime Reality |
| --- | --- | --- |
| **Kenney (`New Platformer Pack 1.1`)** | **Active (433 CC0 PNGs)** | Only 1 cartoon/casual platformer pack exists. Because `artStyle` defaults to `'casual'`, **even cyberpunk runners and zombie games pull the same cartoon grass/explorer/slime PNGs**. |
| **FLUX (`flux-provider.ts`)** | **Not Connected** | `IMAGE_PROVIDER` defaults to `'procedural'`; `flux-provider.ts` is only a fallback wrapper around `procedural-svg.ts`. |
| **ComfyUI (`comfyui-adapter.ts`)** | **Not Running / Offline** | `http://127.0.0.1:8188` unreachable; never produces raster images. |
| **Tiled / Pixelorama** | **Manual Import Only** | Adapters work only if a user manually exports `.tmj` / spritesheets into `data/assets/packs/`. |
| **Procedural SVG (`procedural-svg.ts`)** | **Active Fallback** | Geometric 64–128px SVG shapes keyed only by `artStyle` + `palette`. |

---

## 8. Root Causes Ranked by Severity

1. **CRITICAL — Missing Genre Runtimes & Forced `platformer` Fallback:** No endless-runner or top-down survival mechanic exists, so Unsloth maps disparate genres onto `platformer` (`runtime-entry.ts:34-48`).
2. **CRITICAL — `pipeline.ts:265` Forces `artStyle = 'casual'`:** Ignores LLM `themeDirection`, routing futuristic/horror/cyberpunk games into the cartoon Kenney platformer pack.
3. **HIGH — Single Asset Pack Monopoly:** Only `New Platformer Pack (1.1)` is installed, so every `'casual'`/`'cartoon'` game shares identical SHA-256 PNGs (`bebb5cb0`, `7f642df5`, `4d1ec986`, `db640946`).
4. **HIGH — Non-Scrolling Fixed 4-Archetype Level Generator (`platformer-level-gen.ts`):** All platformers share the same single-screen platform shapes.
5. **MEDIUM — Dead/Unconsumed Agent Outputs:** `gf_asset_structure`/`hazard`/`goal`, `ambientSoundscape`, `eventCues`, `collectFeedback`, `enemyMotion`, and `transitionStyle` are generated and stored in `game.json` but ignored at runtime.
6. **MEDIUM — Semantic Blindness in QA (`packages/qa/src/index.ts`):** Rewards `100/100 ready` to a neon cyberpunk runner rendered with green grass blocks because all 6 PNGs are valid CC0 files.

---

## 9. Evidence-Backed Explanation of Why Games Look Repetitive

When a user enters *"Endless Runner in a futuristic neon city"* or *"Top-down Zombie Survival"*, the LLM **does** generate distinct titles, colors, speeds, and `themeDirection`s. However:
1. `Director` must pick from 9 fixed mechanics -> collapses both into `platformer` (or `tower-defense`).
2. `pipeline.ts:265` discards `themeDirection` for `artStyle` and defaults to `'casual'`.
3. `KenneyCatalogAdapter` sees `'casual'` and returns the **exact same 5 cartoon platformer PNGs** (`explorer`, `grass block`, `slime`, `bush`, `clouds`).
4. `platformer-level-gen.ts` builds the same single-screen `ascending`/`valley`/`towers`/`gauntlet` platforms.
5. `platformer-mechanic.ts` renders the same HUD, red triangle spikes, and circle exit.

**Result:** Three completely different prompts produce games that play almost identically and look visually identical.

---

## 10. Recommended Architectural Changes (Ordered by Priority)

1. **Infer `artStyle` from `Director` / `themeDirection` (`pipeline.ts:265`):** Let `Director` output `artStyle` (`cartoon | pixel | minimalist | fantasy | futuristic | casual`) when user leaves it on `auto`, so cyberpunk/horror prompts do **not** default to `'casual'` and pull cartoon grass packs.
2. **Add Dedicated Endless Runner & Top-Down Survival Mechanics:** Implement scrolling `runner` (auto-scroll, lane/jump/slide, speed ramp) and `topdown-survival` (360° WASD movement, wave spawner, projectiles/upgrades, survival timer) in `gdl` + `packages/runtime`.
3. **Wire Unused Assets & Design Fields in Runtime:** Render `gf_asset_hazard`, `gf_asset_structure`, `gf_asset_goal` in `platformer-mechanic.ts`; consume `collectFeedback`, `enemyMotion`, `transitionStyle`, and `ambientSoundscape` in `runtime`.
4. **Install Genre-Diverse CC0 Asset Packs (or Enable Local Raster Gen):** Add sci-fi/cyberpunk, top-down character, and dungeon CC0 packs to `data/assets/packs/kenney/` so non-platformer games stop borrowing grass tiles.
5. **Add Semantic Theme-to-Asset Check in QA:** Warn/penalize when a `futuristic`/`horror` prompt receives `cartoon` nature assets (`grass`, `bush`, `trees`).
6. **Persist Raw LLM Request/Response Logs (Optional Debug Flag):** Store truncated/full `request_json` + `response_json` in `agent_runs` for instant post-mortem debugging.

---

## 11. Component Disposition Matrix

| Component | Disposition | Reason |
| --- | --- | --- |
| `packages/llm` (`LLMRouter`, `OpenAICompatibleProvider`, `json-extract`) | **Preserve** | Reliable, bounded timeouts, clean JSON repair & retry. |
| `packages/agents/src/pipeline.ts` & `specialists/*` | **Modify** | Remove hardcoded `'casual'` default (`pipeline.ts:265`); let `Director` choose `artStyle`. |
| `packages/gdl` (`schema.ts`, `types.ts`) | **Modify** | Add `runner` and `topdown-survival` mechanic schemas. |
| `packages/runtime` (`BootScene`, `MenuScene`, `ResultsScene`, `audio.ts`) | **Preserve & Extend** | Solid Phaser shell; add `runner` + `topdown-survival` mechanics and wire `hazard`/`structure`/`goal` + `collectFeedback`/`transitionStyle`. |
| `packages/compiler` & `packages/adapters` | **Preserve** | Deterministic builds, strict CSP, self-contained ZIPs work reliably. |
| `packages/qa` | **Modify** | Add semantic prompt-vs-asset mismatch detection. |
| `data/assets/packs/kenney` | **Extend** | Add sci-fi, top-down, and dungeon CC0 packs alongside `New Platformer Pack (1.1)`. |

