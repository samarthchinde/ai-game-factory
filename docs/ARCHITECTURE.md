# Architecture (Version 1)

## System Overview
```mermaid
flowchart LR
  Creator["Creator Web App (apps/web :5173)"] -->|REST + SSE| API["Fastify API & Job Runner (apps/server :8787)"]
  API --> DB["SQLite WAL (data/factory.db)"]
  API --> Pipeline["Typed Agent Pipeline (packages/agents)"]
  Pipeline --> LLM["LLM Gateway & Router (packages/llm)"]
  LLM --> LocalLLM["Unsloth / Ollama / llama.cpp / Mock"]
  Pipeline --> GDL["GDL 1.0 Schema & Validator (packages/gdl)"]
  Pipeline --> Compiler["Static Compiler (packages/compiler)"]
  Compiler --> Runtime["Phaser 3 Runtime Bundle (packages/runtime)"]
  Compiler --> Builds["Static Builds (data/builds)"]
  API --> QA["QA Gates & Playwright Bot (packages/qa)"]
  QA --> Builds
  Builds --> GamesHost["Isolated Games Origin (:8788 /play)"]
  API --> Adapters["Platform ZIP Adapters (packages/adapters)"]
  GamesHost -->|sendBeacon| API
```

## Key Invariants
- **Spec-first:** AI generates GDL JSON, never free-form executable game code.
- **Immutable versions:** Every edit (`agent`, `human`, `template`) creates a new version with `parent_version_id`.
- **Origin isolation:** Generated games run on `GAMES_PORT` (`8788`) inside `<iframe sandbox="allow-scripts">`.

## Deferred to Later Versions
- PostgreSQL + object storage replacing local SQLite/filesystem
- User login & multi-tenant permissions
- LangGraph orchestration, ShieldGemma, IndicTrans2/Sarvam, image/audio generation, multiplayer draw

