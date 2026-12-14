# Team Guide

## Prerequisites
- Node.js 20+ LTS (`nvm use` reads `.nvmrc`)
- Git

## Local Development Workflow
1. Clone the repository and check out the active feature branch.
2. Run `npm run setup` to install dependencies, build packages, and create `.env`.
3. Run `npm run doctor` to verify your environment.
4. Run `npm run dev` to start the API server (`8787`), games server (`8788`), and creator web app (`5173`).

## Connecting a Local LLM (Optional in v1 Foundation)
- By default, `.env` sets `LLM_PROVIDER=mock` so everything runs offline with no GPU.
- To connect Unsloth, Ollama, or `llama.cpp`, update `LLM_PROVIDER=openai` and set `LLM_MAIN_URL`, `LLM_MAIN_MODEL`, and `LLM_MAIN_KEY` in `.env`.
- Run `npm run doctor` to verify the `/models` endpoint is reachable.

## Code Quality Rules
- Strict TypeScript (`no any`).
- All server inputs validated with Zod; errors use `{ error: { code, message, details? } }`.
- Never log secrets or full prompts at `info` level.
- See [CONTRIBUTING.md](../CONTRIBUTING.md) for Git branch and commit conventions.

