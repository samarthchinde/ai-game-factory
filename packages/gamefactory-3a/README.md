# @ai-game-factory/gamefactory-3a

Integration adapter bridging Parivestra AI Game Factory with [OpenDCAI/GameFactory-3A](https://github.com/OpenDCAI/GameFactory-3A) (Apache 2.0) for Three.js 3D asset generation, validation, and runtime assembly.

## Capabilities & Hardware Matrix (RTX 3050 6 GB VRAM / 24 GB RAM / Windows 11)
- **3D Object GLB Composition (`code_asset` + `glb_writer`):** Available locally (Python 3.10+ stdlib, zero GPU weights).
- **Three.js Playable Subsystems (`A3GamePlayable`):** Adapted in `@ai-game-factory/runtime` (`GLTFLoader`, `AnimationMixer`, third-person camera, collectibles, enemies, particles, HUD).
- **TRELLIS.2 (`gen_3d_object`):** Requires ~16–24 GB VRAM locally or Tripo/Meshy/TokenHub API keys.
- **HunyuanWorld-Mirror / WorldPlay (`gen_3d_scene`):** Requires CUDA PyTorch + ~1.5–90 GB weights.
- **Puppeteer + MoMask (`gen_motion`):** Requires CUDA PyTorch + Blender `bpy`.
- **Qwen3-TTS / Woosh-DFlow (`gen_audio`):** Requires CUDA PyTorch weights or Seed/ElevenLabs keys; WebAudio fallback active.

## Build & Test
```powershell
npm run build -w packages/gamefactory-3a
npm test
```

