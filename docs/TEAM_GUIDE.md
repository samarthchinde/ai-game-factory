# Team Guide (For Teammates & Interns)

## 1. Install & Run (Windows PowerShell / macOS / Linux)
```bash
git clone https://github.com/samarthchinde/ai-game-factory
cd ai-game-factory
npm run setup
npm run doctor
npm run dev
```
Open **http://localhost:5173**. By default `.env` uses `LLM_PROVIDER=mock`, so everything works offline with no GPU.

## 2. Connect to a Local AI Model
1. Start Unsloth, Ollama, or `llama.cpp` server (see [docs/MODELS.md](MODELS.md)).
2. Edit `.env`:
   - `LLM_PROVIDER=openai`
   - `LLM_MAIN_URL=...`
   - `LLM_MAIN_MODEL=...`
   - `LLM_MAIN_KEY=...`
3. Run `npm run doctor` or open **Settings** in the web app to confirm the endpoint is reachable.

## 3. Create, Refine, Approve & Export Your First Game
1. On **Create** (`/`), type a prompt (or pick an example chip or template) and click **Create game**.
2. Watch the 12-step live progress timeline.
3. Play the game in the sandboxed preview (toggle **Phone** / **Desktop**).
4. Use **Refine** to request changes in plain words, or **Spec** to edit JSON directly (every save creates a new immutable version).
5. Check **Tests** (QA gates) and **Review**, then click **Approve**.
6. Go to **Publish**, confirm the rights notes checkbox, and export ZIPs for `portal`, `web`, `itch.io`, `telegram`, etc.

## 4. Deploying Exports
- **Own Portal:** Visit `http://localhost:8787/portal` or share the `/play/<projectId>/<version>/` URL.
- **Netlify / Static Web:** Drag and drop the unzipped `web.zip` folder onto Netlify Drop.
- **itch.io:** Create an HTML project, upload `itch.io.zip`, check "This file will be played in the browser", and set viewport to `390x844`.
- **Telegram Mini App:** Host `telegram.zip` on an **HTTPS** URL and configure `@BotFather` using `BOTFATHER_SETUP.md` inside the ZIP.

## 5. Troubleshooting
| Symptom | Fix |
| --- | --- |
| `Server: unreachable` in web header | Run `npm run dev` and check `npm run doctor` for port conflicts on `8787` / `8788`. |
| `LLM_UNAUTHORIZED (401)` | Create an API key in Unsloth Settings and set `LLM_MAIN_KEY` in `.env`. |
| `LLM_UNREACHABLE` | Start your local LLM server or switch `LLM_PROVIDER=mock` in `.env`. |
| `Playwright Chromium` skipped | Run `npx playwright install chromium` and set `QA_BROWSER=on` in `.env`. |

## 6. Contributing with Branches & PRs
See [CONTRIBUTING.md](../CONTRIBUTING.md): never commit to `main`, use `feat/NN-short-name` stacked branches, and run `npm run typecheck && npm run lint && npm test && npm run build` before committing.
