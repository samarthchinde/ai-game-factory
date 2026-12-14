PROMPT 2 OF 2: BUILD THE VERSION 1 FEATURES

Continue in the same repo. First read docs/FACTORY_CONTEXT.md, docs/PROGRESS.md and docs/DECISIONS.md. Save this whole prompt verbatim as docs/V1_BUILD_PLAN.md and commit it on feat/01-foundation ("docs: add v1 build plan"). All rules in FACTORY_CONTEXT.md (git rules, engineering rules, v1 decisions) still apply.

HOW TO WORK
- Build the branches below IN ORDER. Each branch is created from the previous one (stacked). One feature per branch. Local commits only. NEVER push, NEVER touch main.
- Do not stop for approval between branches. Stop only if you are truly blocked, or at the very end. When ambiguous, choose the simplest option and write it in docs/DECISIONS.md.
- After each branch: typecheck + lint + tests pass, docs/PROGRESS.md updated, committed.
- If the session resets, re-read FACTORY_CONTEXT.md, V1_BUILD_PLAN.md and PROGRESS.md and continue from the first unfinished branch.
- PRIORITY: branches 02 to 08 form the core loop and must work first. If time runs short, cut in this order: draw mechanic (10), analytics (12), extra polish (13).

THE CORE FLOW (what version 1 must do)
prompt -> moderate -> Director plan -> content -> theme -> (translate) -> assemble + validate (repair loop) -> save version -> compile -> quality gates -> AI design review -> listing copy -> human approves -> export packages for platforms. Plus: refine in plain words, edit the spec by hand, start from a template, version history.

==================== BRANCH 02: feat/02-gdl (packages/gdl) ====================
- JSON Schema (draft 2020-12) for the Game Definition Language "1.0", plus hand-written TypeScript types that match.
- Top level: gdlVersion, identity {id (slug), title, description, locales[] (default ["en"]), ageRating "all"}, mechanic {type: quiz|guess|match|dodge|stack|draw, params}, content, scoring {pointsPerCorrect, timeBonus, streakBonus}, input[], theme {palette {primary, accent, background, text}, fontFamily (web-safe stack choices only), emoji {icon}}, audio {preset: playful|calm|arcade|none}, strings {locale: {key: text}} (UI overrides), social {scorecard, shareText}, monetisation {adMoments[]} (stored but disabled in v1), distribution {targets[]}.
- Any text may be a plain string (default locale) or an object {locale: string}; provide normalizeLocalized().
- Per-mechanic params + content schemas, discriminated by mechanic.type:
  quiz: content.questions[5..30] {prompt, options[2..4], answerIndex, explanation?, emoji?}; params {secondsPerQuestion 5..60 (20), shuffle}
  guess: content.items[5..20] {answer, aliases?, clues[2..5] (hardest first), options[3..5] containing the answer, emoji?}; params {maxAttempts, pointsDecayPerClue}
  match: content.pairs[4..12] {a, b} (text or emoji); params {mode: memory|pairs, timeLimitSeconds?}
  dodge: params {playerEmoji, obstacleEmojis[1..5], collectibleEmojis[0..3], lives 1..5, baseSpeed, speedRamp, spawnEveryMs, goalScore?}; no content
  stack: params {blockColors[], startWidth, speed, speedRamp, perfectTolerancePx, targetLevel?}; no content
  draw: content.prompts[5..20] {word, hint?}; params {secondsPerPrompt 15..120, brushColors[], brushSizes[]}
- validateSpec(spec) -> { ok, issues[{ path, code, message }] } using Ajv 2020 + ajv-formats. Messages must be clear enough to feed back to an LLM.
- Semantic checks: unique ids, answerIndex within options, options unique and short (<= 60 chars), prompts <= 200 chars, guess answer present in options, every locale in identity.locales has text, no empty strings, spec <= 200 KB.
- normalizeSpec(spec) -> { spec, repairs[] }: forgiving but safe (trim, dedupe, clamp numbers, fill defaults, convert plain strings). Small models are sloppy, so normalize BEFORE validating.
- mergePartialSpec(spec, partial): replaces whole top-level sections only (used by "refine").
- Starter templates in packages/gdl/templates/*.json: one per mechanic, plus "quiz-indian-cities" with en + hi. Each has {id, name, description, mechanic}.
- Tests: valid fixture per mechanic passes; at least 25 invalid fixtures each give a specific issue; normalize repairs; merge; every template validates.

==================== BRANCH 03: feat/03-runtime (packages/runtime) ====================
- Phaser 3 + Vite library build -> dist/runtime.js (IIFE) exposing window.GameFactory.start({ spec, container, analyticsUrl?, versionId?, platform? }). No external network requests at runtime. System font stacks only.
- Keep ALL game logic in pure TypeScript modules (state machine, scoring, quiz logic, i18n, storage) that do not import Phaser, so they are unit-testable. Phaser scenes stay thin.
- Scenes: Boot, Menu (title, description, Start, language switcher if more than one locale, sound toggle), Play (delegates to the mechanic from a registry), Pause overlay (button, Esc/P, auto-pause when the tab is hidden), Results (score, best score, Replay, Share via navigator.share or copy link, back to Menu).
- Responsive: scale to fit, minimum design size 360x640, portrait and landscape layouts, crisp on high-DPI. Touch targets >= 48px.
- Input abstraction: pointer, touch and keyboard become tap, move and action events. Mechanics never read raw input.
- Event bus: game_started, level_started, level_completed, game_finished, game_replayed, game_paused, game_resumed. Payload: gameId, versionId, sessionId (random, anonymous), ts, props. Sinks: console (dev), window.parent.postMessage({type:"gf:event"}) (for the preview), and batched navigator.sendBeacon to analyticsUrl when provided.
- Platform hooks: interface PlatformAdapter { init, saveProgress, submitScore, showAd, share, pause, resume, close, capabilities } with no-op defaults, overridable through window.__PLATFORM__. authenticate() and purchase() exist as optional stubs that report "unsupported".
- Storage: localStorage wrapper with in-memory fallback, namespaced by game id (best score, language, sound).
- i18n: UI strings in English and Hindi built in; spec.strings override them; content text resolved by locale.
- Audio: procedural WebAudio sound effects (correct, wrong, tap, win, lose, tick) with presets playful/calm/arcade. No audio files. Unlock on first tap. Mute persists.
- Test hook: when the URL has ?test=1, expose window.__GAME_TEST__ { getState(), act(name, arg?), solve() }. Every mechanic implements it so QA bots can play deterministically.
- Mechanic interface { id, create(scene, ctx), destroy(), getTestHooks() } with a registry.
- Implement the QUIZ mechanic fully: question card, 2-4 answer buttons, timer bar, score, streak, correct/wrong feedback with explanation, progress indicator; each question is a "level".
- A dev page packages/runtime/dev/index.html that runs any template by query parameter.
- Tests (Vitest): event order, input mapping, storage fallback, i18n resolution, scoring and quiz logic.

==================== BRANCH 04: feat/04-compiler (packages/compiler + serving) ====================
- compile(spec, { outDir, runtimeDist, analyticsUrl?, platform? }) -> { hash, files, sizeBytes, warnings }. Validate and normalize first; refuse invalid specs.
- Output is a static folder: index.html (viewport meta, favicon from the game emoji, share meta tags, NO external URLs, restrictive Content-Security-Policy meta tag), runtime.js, game.json, manifest.json (gameId, versionId, specHash, runtime version, per-file sha256).
- Deterministic: same spec + same runtime = same hash (sort keys, exclude timestamps from the hash).
- Size budget: warn above 3 MB, fail above 6 MB (configurable).
- Server: POST /api/projects/:id/versions/:n/build, and the SECOND listener on GAMES_PORT serving /play/:projectId/:versionNumber/ with security headers (CSP, X-Content-Type-Options). The web app will embed games with <iframe sandbox="allow-scripts">.
- Tests: determinism (compile twice, same hash), invalid spec refused, expected files present, no external URLs in index.html, path traversal on /play is blocked.

==================== BRANCH 05: feat/05-llm-gateway (packages/llm) ====================
- LLMProvider interface. OpenAICompatibleProvider (fetch to {baseUrl}/chat/completions, Bearer key, AbortController timeout, typed errors: Unreachable, Unauthorized (hint: create an API key in Unsloth Settings), ModelNotFound, Timeout, BadResponse) and a listModels() for the doctor. MockProvider returning deterministic fixtures per task, driven by prompt keywords, with MOCK_FAIL_FIRST_N to exercise retries.
- callJSON({ task, system, user, validate, maxRetries = 3 }): strips <think>...</think> blocks and markdown fences, extracts the first balanced JSON value, applies a small safe repair (trailing commas, single quotes), validates, and on failure retries by sending the previous output plus the exact issue list ("fix these problems, return ONLY the corrected JSON") at lower temperature. Records every call in agent_runs.
- Router: tasks plan, content, theme, translate, revise, distribution -> main endpoint; review -> reviewer endpoint. If the reviewer is not configured it falls back to main and flags reviewerIndependent=false (surface this in the UI).
- Small-model-friendly prompting: short prompts, the schema summary plus ONE example, one call per section (plan, content, theme) instead of one giant spec, chunked content generation, explicit max_tokens.
- Global semaphore LLM_CONCURRENCY (default 1) because the model runs on one local GPU.
- `npm run eval:llm`: runs 10 fixed prompts through the real pipeline tasks and prints a table (task, valid %, average attempts, average latency, sample failures), saved to data/eval/<timestamp>.json. Accept --main-model= to compare models. This is how we choose Qwen3.5 4B vs 9B objectively.
- Tests with a local fake HTTP server simulating the OpenAI API: think tags, fenced JSON, invalid-then-valid output, 401, timeout.

==================== BRANCH 06: feat/06-qa-gates (packages/qa) ====================
- runGates(buildDir, spec, opts) -> QAReport { passed, gates[{ id, name, status: pass|fail|warn|skipped, durationMs, details }], metrics { loadMs, fps, sizeBytes } }.
- Gates without a browser: 1 spec validation, 2 semantic checks, 3 bundle integrity (manifest hashes, size budget, no external URLs), 4 content safety (blocklist of slurs, sexual content, self-harm instructions, phone/email patterns, in packages/qa/data, English plus basic Hindi/Hinglish).
- Gate 5, browser smoke test with Playwright chromium (OPTIONAL): serve the build on a random local port; viewports 390x844 and 1280x720; assert load under 8 s, canvas visible, no console errors, no failed requests; start the game and let a per-mechanic bot (packages/qa/bots/<mechanic>.ts, using window.__GAME_TEST__) play to the end; assert event order game_started -> level_started -> game_finished and that the Results screen appears; test Replay, Pause and Resume; record load time and average FPS; save screenshots of menu, play and results. If chromium is missing or QA_BROWSER=off, the gate is "skipped" with the hint `npx playwright install chromium`.
- `npm run qa -- <buildDir>` CLI. Report saved to the database and to the data folder.
- Tests: a known-good build passes; known-bad fixtures are caught (broken answerIndex, an external URL, a console error, an unsafe word); the browser gate skips cleanly when chromium is missing.

==================== BRANCH 07: feat/07-pipeline-api (packages/agents + apps/server) ====================
Generation job steps, each stored in job_steps with attempts and detail:
 1 moderate_prompt (safety check; reject with PROMPT_REJECTED)
 2 director: task plan -> { title, mechanic, audience, locales, difficulty, themeDirection, itemCount, tone }. Honour a mechanic or template chosen by the user.
 3 content: task content -> mechanic-specific content and params, in chunks for large sets, deduplicated
 4 theme: task theme -> palette, emoji, audio preset, UI string overrides
 5 translate: one call per extra locale (main model in v1)
 6 assemble: build the spec deterministically, normalize, validate. If invalid, send the issues to the agent that owns the failing path (content.* -> content, theme.* -> theme) and retry up to 3 times; otherwise fail the step with details and offer "start from a template instead".
 7 save_version (immutable, source "agent")
 8 compile
 9 qa gates
 10 review: task review on the REVIEWER model -> { score 1..10, strengths[], problems[], suggestions[] }, advisory only, stored in reviews
 11 distribution_copy: task distribution -> title options, description, tags, share text per target, stored in versions.listing_json
 12 done -> project status ready_for_review
Steps 10 and 11 are non-critical: on failure, warn and continue.
- Job runner: in-process queue (concurrency from config), persisted. On server restart, running jobs become failed "interrupted" and can be retried. Support cancel and retry.
- Other jobs: "revise" (instruction in plain words, task revise returns a PARTIAL spec of changed top-level sections, merged with mergePartialSpec, validated, saved as a new version with a parent link, then compile + QA), "manual edit" (PATCH spec -> validate -> new version, source "human" -> compile + QA), "from template" (no LLM; optional personalize step that rewrites content for a topic).
- REST API under /api (zod validation, consistent errors, paginated lists):
  POST /projects {prompt?, templateId?, options{mechanic?, locales?, audience?}} -> {project, jobId}
  GET /projects, GET /projects/:id
  GET /projects/:id/versions/:n; PATCH /projects/:id/versions/:n/spec
  POST /projects/:id/revise {instruction, fromVersion?}
  POST /projects/:id/versions/:n/rebuild
  POST /projects/:id/versions/:n/review {decision: approve|changes_requested, notes, reviewer}
  GET /jobs/:id; GET /jobs/:id/events (Server-Sent Events with step updates); POST /jobs/:id/retry; POST /jobs/:id/cancel
  GET /templates; GET /mechanics; GET /doctor (provider status, model ids, reviewerIndependent, Playwright status)
  Responses include the preview URL: {GAMES_BASE_URL}/play/:projectId/:n/
- Prompt length cap 2000 characters. User name comes from an X-User header and is stored as created_by (no login in v1).
- Tests with MockProvider: a full run reaches ready_for_review with all 12 steps recorded; the repair loop works (MOCK_FAIL_FIRST_N); invalid LLM output fails with a useful error; revise creates v2 with a parent; API contract tests with inject; SSE test.

==================== BRANCH 08: feat/08-web-ui (apps/web) ====================
Minimal, clean, responsive. No UI libraries.
- Create page "/": large textarea "Describe your game", 5 example prompt chips, options (Mechanic: Auto + the six; Language: English / Hindi / both), "Create game", and a grid of template cards ("or start from a template").
- Project page "/projects/:id": live generation timeline from SSE (step names, status, attempts, time; errors with Retry and "Use a template instead"). Then: preview iframe (sandbox="allow-scripts") with a phone / desktop size toggle and Reload; tabs:
  Refine (type "make it harder" or "add 5 questions about cricket" -> new version), Spec (JSON editor with live validation issues, Save -> new version), Tests (gates table, metrics, screenshots), Review (AI review summary, Approve / Request changes + notes), Versions (list, open, restore, which sections changed), Publish (placeholder until branch 11), Stats (placeholder until branch 12).
- Projects list "/projects" with status badges.
- Settings "/settings": calls /api/doctor and shows LLM reachable, model ids, whether the reviewer is independent, Playwright installed, each with a "how to fix" line; display-name field saved in localStorage and sent as X-User.
- Loading, empty and error states everywhere; keyboard accessible.
- Tests (Vitest + Testing Library, mocked fetch): create flow, spec editor validation.
- MILESTONE: run the whole flow manually, first with the mock provider, then with the real local model. Record the result and timings in docs/PROGRESS.md. At this point a user can type a prompt and play a quiz game.

==================== BRANCH 09: feat/09-mechanics-guess-match ====================
- guess: clue card revealing clues progressively; 3-5 answer buttons; points decay per clue; wrong answers cost an attempt; end summary.
- match: memory mode (flip two cards, move counter, optional timer) and pairs mode (tap A then B); cards scale to the screen.
- Each mechanic: Phaser scene + pure logic + __GAME_TEST__ hooks + a QA bot + unit tests + its starter template passing all gates. Update the Director prompt so it can choose these. Generate docs/mechanics.md from the schemas (also used in agent prompts).

==================== BRANCH 10: feat/10-mechanics-dodge-stack-draw ====================
- dodge: touch drag or arrow keys, spawner with speed ramp, lives, collectibles, score by time and pickups.
- stack: moving block, tap to drop, trim the overhang, perfect-drop bonus, speed ramp, game over when nothing overlaps.
- draw: v1 is a solo sketch challenge: canvas with pointer drawing, brush colors and sizes, undo and clear, prompt word with a timer, next prompt, results gallery with "Save image" (PNG) and share. No AI judging in v1 and no multiplayer yet. State this honestly in the UI and docs.
- Same per-mechanic requirements as branch 09 (bot hooks, tests, template passing the gates). Update the Director prompt for all six.

==================== BRANCH 11: feat/11-publishing (packages/adapters + server + Publish tab) ====================
- exportGame({ versionId, target, options }) -> { zipPath, files, notes[], checklist[] }. ZIPs are written to data/exports/<project>/<version>/<target>.zip with a pure-JS zip library (no native dependencies). Each ZIP has index.html at the ROOT, platform.js (the platform adapter shim), README.txt with step-by-step instructions, listing.json (from the distribution step) and rights.json.
- Targets:
  portal: games are served by this server, plus a minimal public page /portal listing approved games, and a shareable link (include the LAN IP in the notes).
  web: generic static hosting package (Netlify drag-and-drop, GitHub Pages, any host).
  itch.io: ZIP with index.html at root and upload instructions (HTML project, "played in the browser", recommended 390x844 embed).
  telegram: telegram-bridge.js using window.Telegram.WebApp (ready, expand, share), plus BOTFATHER_SETUP.md. State clearly that the game must be hosted on an HTTPS URL and that v1 does not register the bot.
  discord: scaffold and guide for an Embedded App SDK Activity. Mark status "manual - scaffold only". Do NOT claim a working integration.
  crazygames, poki, youtube-playables: a "submission kit" (ZIP + SUBMISSION_CHECKLIST.md + metadata). These platforms review submissions, so status is "needs platform review - not auto-published". Write every platform-specific limit or SDK requirement as "VERIFY in the platform's current developer docs" instead of inventing numbers.
- rightsCheck(spec, targets) -> notes: all assets are procedural (no third-party assets), AI-generated content disclosure, a warning when poki is combined with other web portals (exclusivity terms can restrict this), age-appropriateness. The UI requires ticking "I reviewed these notes" before export.
- Export is allowed only for versions with a human "approve" review and QA not failed. An override with a written reason is allowed and logged.
- API: POST /projects/:id/versions/:n/exports {targets[]} (runs as a job), GET list, GET /api/exports/:id/download (path-traversal safe).
- Publish tab: target cards with status badges (Ready / Needs platform review / Manual), rights notes + confirmation, Export buttons, download links, a "How to deploy" section per target, copy share link.
- Tests: every adapter yields a ZIP with the expected files and index.html at root; telegram shim contains ready(); poki + other portals triggers the exclusivity note; export is blocked without approval; download endpoint rejects path traversal.

==================== BRANCH 12: feat/12-analytics ====================
- POST /api/events (batch, validated, size-capped, rate-limited, anonymous session ids, unknown versions ignored; CORS allows the games origin). Preview-iframe events are marked platform "preview" and excluded from stats by default.
- GET /api/projects/:id/stats -> plays, completions, completion rate, replay rate, pause rate, average session duration, average score, by platform / locale / device, daily series, and rule-based "insights" (for example completion under 40% -> "Players quit early: shorten the game or reduce time pressure").
- Stats tab: counters and a small SVG sparkline, no chart library.
- Tests with seeded events.

==================== BRANCH 13: feat/13-hardening-team ====================
- Security: body size limits, zod everywhere, path-traversal tests for /play and downloads, per-IP rate limit on generation endpoints, no secrets in logs, .env never served, games origin isolated.
- Reliability: job timeouts, SQLite WAL, `npm run backup` (copies the DB and specs), a cleanup script for old builds.
- E2E: `npm run e2e` starts the server with the mock provider, creates a game through the API, waits for the job, approves it, exports every target and asserts the ZIPs. `npm run e2e:browser` (Playwright, optional) drives the UI create flow.
- Team docs: docs/TEAM_GUIDE.md for interns (install, connect to a model, create the first game, refine, export, deploy to itch.io / Netlify / Telegram, troubleshooting table, how to contribute with branches and PRs). docs/MODELS.md (Qwen3.5 sizes by hardware, Phi-4-mini reviewer, how to run Unsloth / Ollama / llama.cpp as an OpenAI-compatible endpoint, where URL / model / key go, how one strong PC can serve the whole team over the LAN, the eval script). docs/ARCHITECTURE.md (v1 diagram in Mermaid, plus the "later" list). docs/ROADMAP.md (IndicTrans2 / Sarvam for Hindi, ShieldGemma, FLUX.1-schnell / Z-Image-Turbo / BiRefNet art, Stable Audio Open Small / ACE-Step sound, multiplayer draw, PostgreSQL, login, LangGraph).
- Final full run: typecheck, lint, test, build, doctor, e2e.

==================== DEFINITION OF DONE FOR VERSION 1 ====================
1. A fresh clone on another machine: `npm run setup && npm run dev`, set the LLM variables in .env (or keep the mock), and it works.
2. Typing a prompt produces a validated, compiled, tested, playable game, with a live progress view and an AI review.
3. The user can refine it in words, edit the spec, restore versions, and approve it.
4. Approved games export to ZIP packages for every target, with honest status labels.
5. All tests pass. Nothing has been pushed. main is untouched.

FINAL REPORT (then stop): list the branches in order with a one-line summary each, test results, what works with the real model versus the mock, what is not done, and the exact git commands to push each branch in order (DO NOT run them, I will approve first).
