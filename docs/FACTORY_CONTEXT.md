PRODUCT
A creator types an idea. A Game Director and specialist agents write a structured game spec (JSON, called GDL). A deterministic compiler turns the spec into a static Phaser 3 game. Automated quality gates run, a human approves, and the game is exported as packages for platforms (own portal, itch.io, Telegram, Discord, game portals). The AI writes a validated spec, never free-form code.

LAYERS
1 Creator web app -> 2 Game Director -> 3 Specialist agents -> 4 GDL spec + mechanics library -> 5 Compiler + tests + quality gates -> 6 Publishing adapters -> 7 Analytics / Game Intelligence Brain.

VERSION 1 DECISIONS (fixed, do not revisit)
- TypeScript everywhere. Node 20+ LTS. npm workspaces (no pnpm or yarn needed). No Python.
- Frontend: React + Vite + TypeScript, plain CSS, no UI framework. Minimal.
- Backend: Fastify + TypeScript. SQLite via better-sqlite3 behind repository interfaces (so PostgreSQL can replace it later). Plain SQL migration files. No ORM.
- Game runtime: Phaser 3, prebuilt into one browser bundle. Games are static folders. No custom engine.
- AI: local open-weight models behind an OpenAI-compatible HTTP API. Supported servers: Unsloth (http://localhost:PORT/v1 with a Bearer key like sk-unsloth-...; the CLI prints the exact URL and key), Ollama (http://localhost:11434/v1), llama.cpp server (http://localhost:8080/v1). Base URL, model name and API key are CONFIG ONLY, never hard-coded.
- Do NOT rely on the server supporting JSON-schema / response_format. Ask for JSON in the prompt, extract it, validate it with Ajv, retry with the error list.
- A `mock` LLM provider must exist so the whole app and every test run with no GPU and no internet.
- Orchestration: our own small typed pipeline with steps persisted in the database. No LangChain or LangGraph in v1.
- Models: author model = Qwen3.5 (size depends on hardware: 2B / 4B / 9B), reviewer model = Phi-4-mini-instruct (a different model from the author). Later, not in v1: ShieldGemma (safety), IndicTrans2 / Sarvam (Indian languages), FLUX.1-schnell / Z-Image-Turbo / BiRefNet (art), Stable Audio Open Small / ACE-Step (sound).
- No cloud services, no paid APIs. Everything runs on the user's machine.
- Cross-platform: no global installs beyond Node. Avoid dependencies that need a compiler. Use node:path for paths. No bash-only scripts: write helper scripts in Node (.mjs).

ENGINEERING RULES
- Strict TypeScript, no `any`. Small files. Every package has a README (purpose, run, test).
- Every feature ships with tests. A branch is not done until typecheck, lint and tests pass and you have shown the real output.
- Validate all input (zod on the server). Errors use one shape: { error: { code, message, details? } }.
- Structured logging with pino. Never log secrets or full prompts at info level.
- Config only through a zod-validated env loader. No hard-coded ports or URLs.
- Specs are immutable once saved: every edit creates a new version with a parent link.
- Simplest working option wins. Record non-obvious decisions in docs/DECISIONS.md.

GIT RULES (strict)
- Repo: https://github.com/samarthchinde/ai-game-factory
- NEVER commit directly to `main`. NEVER push anything to any remote unless I explicitly say "yes, push" in chat. Never use --force.
- One branch per feature, named feat/NN-short-name, STACKED: feat/01-foundation starts from main, feat/02-... starts from feat/01-..., and so on. Merge order = numeric order.
- Conventional commits (feat:, fix:, test:, docs:, chore:). Small commits, one logical change each.
- Never mix two features in one branch.
- Never commit: .env, data/, node_modules, build output, exports, model files, files over 1 MB.
- At the end of every branch: typecheck + lint + tests pass, docs/PROGRESS.md updated (branch, what is done, how to test, known gaps), everything committed locally.

