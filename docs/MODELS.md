# Local AI Models Guide

## Version 1 Model Roles
- **Author Model (`LLM_MAIN_MODEL`):** `Qwen3.5` (size depends on hardware):
  - `2B`: 4–6 GB VRAM / CPU laptop (fastest, best for templates & simple quizzes)
  - `4B`: 8 GB VRAM (recommended daily driver)
  - `9B`: 12–16+ GB VRAM (highest JSON accuracy & richer clues)
- **Reviewer Model (`LLM_REVIEW_MODEL`):** `Phi-4-mini-instruct` (separate model from the author so design review is independent).

## Supported OpenAI-Compatible Servers
1. **Unsloth:**
   - Start Unsloth inference server; copy the printed URL and `sk-unsloth-...` key.
   - `.env`: `LLM_MAIN_URL=http://localhost:<PORT>/v1`, `LLM_MAIN_KEY=sk-unsloth-...`
2. **Ollama:**
   - `ollama pull qwen3.5:4b`
   - `.env`: `LLM_MAIN_URL=http://localhost:11434/v1`, `LLM_MAIN_MODEL=qwen3.5:4b`, `LLM_MAIN_KEY=ollama`
3. **llama.cpp server:**
   - `llama-server -m qwen3.5-4b.gguf --port 8080`
   - `.env`: `LLM_MAIN_URL=http://localhost:8080/v1`, `LLM_MAIN_MODEL=qwen3.5-4b`, `LLM_MAIN_KEY=llamacpp`

## Sharing One Strong PC Over LAN
- Bind the LLM server on `0.0.0.0` on the host machine.
- Teammates set `LLM_MAIN_URL=http://<HOST_LAN_IP>:11434/v1` in their `.env` and keep `LLM_CONCURRENCY=1` to avoid saturating the shared GPU.

## Benchmarking Models (`eval:llm`)
Compare models objectively across 10 fixed prompts:
```bash
npm run eval:llm -- --main-model=qwen3.5:4b
```
Reports are saved to `data/eval/<timestamp>.json`.

