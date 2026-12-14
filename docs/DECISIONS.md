# Architecture & Engineering Decisions

## 001. Monorepo & Tooling (feat/01-foundation)
- **npm workspaces** with ESM (`"type": "module"`) and `NodeNext` TypeScript resolution across all `apps/*` and `packages/*`.
- **Vitest** configured at root (`vitest.config.ts`) so `npm test` runs all app and package tests in one pass, while each workspace also exposes `npm test -w <workspace>`.
- **ESLint 9 flat config** (`eslint.config.mjs`) with `@typescript-eslint/no-explicit-any: error` to enforce strict typing.

## 002. Separate Origin for Generated Games (`GAMES_PORT`)
- Generated HTML5 games are served by a dedicated Fastify listener on `GAMES_PORT` (default `8788`), separate from the API/creator app on `PORT` (default `8787`). This isolates game execution from the creator app origin.

## 003. Version Immutability Enforcement
- Version immutability is enforced at two layers:
  1. `SqliteVersionRepository.update()` throws `ImmutableVersionError` (HTTP `409`, `VERSION_IMMUTABLE`).
  2. SQLite `BEFORE UPDATE ON versions` trigger (`versions_immutable_update`) aborts any raw SQL `UPDATE` on `versions`.

## 004. Cross-Platform Node Scripts
- `setup.mjs`, `dev.mjs`, and `doctor.mjs` are written in pure Node.js using `node:path` and `node:child_process` so Windows PowerShell, macOS, and Linux behave identically without bash or global CLI dependencies.

