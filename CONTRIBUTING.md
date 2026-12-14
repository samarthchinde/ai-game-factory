# Contributing to Parivestra AI Game Factory

## Git Workflow (Strict)
1. **Never push directly to `main`.** All work happens on feature branches.
2. **Branch naming:** `feat/NN-short-name` (e.g. `feat/01-foundation`, `feat/02-gdl-compiler`).
3. **Stacked branches:** `feat/01-foundation` branches from `main`, `feat/02-...` branches from `feat/01-...`, and so on. Merge in numeric order.
4. **Conventional commits:** Use `feat:`, `fix:`, `test:`, `docs:`, `chore:`. Keep commits small — one logical change each.
5. **Never mix two features** in one branch.
6. **Never commit:** `.env`, `data/`, `node_modules/`, `dist/`, `build/`, `exports/`, model files, or files over 1 MB.

## Pre-PR Checklist
Before opening or updating a PR, run:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
Ensure `docs/PROGRESS.md` reflects what is done, how to test it, and any known gaps.

