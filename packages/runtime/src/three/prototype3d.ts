import type { Prototype3DSpec } from '@ai-game-factory/gdl';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ProceduralAudio } from '../core/audio.js';
import { EventBus } from '../core/events.js';
import { resolveLocalizedText } from '../core/i18n.js';
import { GameStorage } from '../core/storage.js';
import { setGlobalTestHooks } from '../scenes/session.js';

type Biome = 'fantasy_forest' | 'futuristic_cyber' | 'cartoon_island' | 'deep_space' | 'race_circuit';

function inferBiome(spec: Prototype3DSpec): Biome {
  if (spec.mechanic.params.biome) return spec.mechanic.params.biome;
  if (spec.mechanic.params.mode === 'space') return 'deep_space';
  if (spec.mechanic.params.mode === 'racing3d') return 'race_circuit';
  const art = spec.theme.artStyle ?? 'casual';
  if (art === 'fantasy') return 'fantasy_forest';
  if (art === 'futuristic' || art === 'pixel') return 'futuristic_cyber';
  return 'cartoon_island';
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

async function loadGlbMap(spec: Prototype3DSpec): Promise<Map<string, THREE.Group>> {
  const loader = new GLTFLoader();
  const map = new Map<string, THREE.Group>();
  const assets = spec.assets ?? [];

  await Promise.all(
    assets.map(async (asset) => {
      if (!asset.dataUri?.startsWith('data:model/gltf-binary;base64,')) return;
      try {
        const b64 = asset.dataUri.slice('data:model/gltf-binary;base64,'.length);
        const buf = base64ToArrayBuffer(b64);
        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          loader.parse(buf, '', resolve, reject);
        });
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
            if (mat && mat.isMeshStandardMaterial) {
              const name = (mat.name || '').toLowerCase();
              if (name.includes('gem') || name.includes('visor') || name.includes('beacon') || name.includes('eyes')) {
                mat.emissive = mat.color.clone();
                mat.emissiveIntensity = 0.45;
              }
              mat.needsUpdate = true;
            }
          }
        });
        map.set(asset.id, gltf.scene);
      } catch {
        // Fallback procedural mesh will be used
      }
    }),
  );

  return map;
}

export function startPrototype3D(opts: {
  spec: Prototype3DSpec;
  container: HTMLElement | string;
  analyticsUrl?: string;
  versionId?: string;
}): { destroy(): void } {
  const { spec, container, analyticsUrl, versionId } = opts;
  const hostEl =
    typeof container === 'string'
      ? (document.getElementById(container) ?? document.body)
      : container;

  const storage = new GameStorage(spec.identity.id);
  const audio = new ProceduralAudio(
    spec.audio.preset,
    storage.isMuted(),
    spec.audio.sfxVolume ?? 0.75,
    spec.audio.music?.volume ?? 0.3,
  );
  const events = new EventBus({
    gameId: spec.identity.id,
    versionId,
    platform: 'web',
    analyticsUrl,
  });

  const params = spec.mechanic.params;
  const mode = params.mode ?? 'collector';
  const half = params.arenaSize / 2;
  const biome = inferBiome(spec);
  const titleText = resolveLocalizedText(spec.identity.title, spec.identity.locales[0] ?? 'en');
  const collectibleLabel = params.collectibleName ?? (mode === 'space' ? 'beacons' : mode === 'racing3d' ? 'checkpoints' : mode === 'survival' ? 'resources' : 'crystals');

  hostEl.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.style.position = 'relative';
  wrapper.style.width = '100%';
  wrapper.style.height = '100%';
  wrapper.style.overflow = 'hidden';
  wrapper.style.background = spec.theme.palette.background;
  hostEl.appendChild(wrapper);

  const hud = document.createElement('div');
  hud.style.cssText =
    'position:absolute;top:10px;left:12px;right:12px;display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:10px;background:rgba(15,23,42,0.78);border:1px solid rgba(255,255,255,0.14);color:#f8fafc;font-family:system-ui,sans-serif;font-size:13px;font-weight:700;pointer-events:none;z-index:10;';
  wrapper.appendChild(hud);

  // Mobile touch D-pad
  const touchPad = document.createElement('div');
  touchPad.style.cssText =
    'position:absolute;bottom:14px;left:14px;display:grid;grid-template-columns:repeat(3,40px);gap:4px;z-index:15;opacity:0.78;';
  touchPad.innerHTML = `
    <div></div><button data-k="w" style="height:40px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-weight:bold;cursor:pointer">▲</button><div></div>
    <button data-k="a" style="height:40px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-weight:bold;cursor:pointer">◀</button>
    <button data-k="s" style="height:40px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-weight:bold;cursor:pointer">▼</button>
    <button data-k="d" style="height:40px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-weight:bold;cursor:pointer">▶</button>
  `;
  wrapper.appendChild(touchPad);

  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(9,11,15,0.84);color:#f8fafc;font-family:system-ui,sans-serif;z-index:20;gap:12px;text-align:center;padding:20px;';
  wrapper.appendChild(overlay);

  const biomeColors =
    biome === 'deep_space'
      ? { skyTop: '#020617', skyBottom: '#0f172a', fog: 0x020617, groundBase: '#050914', groundAlt: '#0f172a' }
      : biome === 'race_circuit'
        ? { skyTop: '#090d16', skyBottom: '#1e1b4b', fog: 0x0f172a, groundBase: '#1e293b', groundAlt: '#334155' }
        : biome === 'fantasy_forest'
          ? { skyTop: '#0f2922', skyBottom: '#2d5a47', fog: 0x16382d, groundBase: '#1b4332', groundAlt: '#2d6a4f' }
          : biome === 'futuristic_cyber'
            ? { skyTop: '#020617', skyBottom: '#0f172a', fog: 0x070d1f, groundBase: '#0f172a', groundAlt: '#1e293b' }
            : { skyTop: '#0284c7', skyBottom: '#bae6fd', fog: 0x38bdf8, groundBase: '#3f6212', groundAlt: '#65a30d' };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(biomeColors.fog);
  scene.fog = new THREE.FogExp2(biomeColors.fog, 0.015);

  // Gradient Sky Dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const sCtx = skyCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, biomeColors.skyTop);
    grad.addColorStop(1, biomeColors.skyBottom);
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 4, 128);
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  scene.add(skyDome);

  const width = wrapper.clientWidth || 360;
  const height = wrapper.clientHeight || 640;
  const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 220);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  wrapper.appendChild(renderer.domElement);

  const onResize = () => {
    const w = wrapper.clientWidth || width;
    const h = wrapper.clientHeight || height;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.05));
  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
  dirLight.position.set(14, 24, 14);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
  rimLight.position.set(-12, 10, -14);
  scene.add(rimLight);

  // Mode-specific 3D environment landmarks: starfield for space, oval circuit for racing3d
  if (mode === 'space') {
    const starGeo = new THREE.BufferGeometry();
    const starVerts: number[] = [];
    for (let i = 0; i < 320; i++) {
      starVerts.push((Math.sin(i * 19.7) * 0.5) * 140, Math.abs(Math.cos(i * 7.1)) * 60 + 4, (Math.cos(i * 13.3) * 0.5) * 140);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starVerts, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.45 })));
    // Distant planet
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 24, 24),
      new THREE.MeshStandardMaterial({ color: params.collectibleColor, roughness: 0.6 }),
    );
    planet.position.set(18, 12, -26);
    scene.add(planet);
  } else if (mode === 'racing3d') {
    const trackRing = new THREE.Mesh(
      new THREE.RingGeometry(half * 0.42, half * 0.85, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8, side: THREE.DoubleSide }),
    );
    trackRing.rotation.x = -Math.PI / 2;
    trackRing.position.y = 0.03;
    scene.add(trackRing);
    const curbOuter = new THREE.Mesh(
      new THREE.RingGeometry(half * 0.85, half * 0.9, 48),
      new THREE.MeshStandardMaterial({ color: params.collectibleColor, emissive: params.collectibleColor, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    );
    curbOuter.rotation.x = -Math.PI / 2;
    curbOuter.position.y = 0.04;
    scene.add(curbOuter);
  }

  // Procedural textured ground (stone/moss/cyber tiles instead of bare grid)
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 256;
  groundCanvas.height = 256;
  const gCtx = groundCanvas.getContext('2d');
  if (gCtx) {
    gCtx.fillStyle = biomeColors.groundBase;
    gCtx.fillRect(0, 0, 256, 256);
    gCtx.fillStyle = biomeColors.groundAlt;
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        if (((x + y) / 32) % 2 === 0) {
          gCtx.globalAlpha = 0.25;
          gCtx.fillRect(x, y, 32, 32);
        }
      }
    }
    gCtx.globalAlpha = biome === 'futuristic_cyber' ? 0.35 : 0.12;
    gCtx.strokeStyle = biome === 'futuristic_cyber' ? '#22d3ee' : '#ffffff';
    gCtx.lineWidth = 2;
    gCtx.strokeRect(0, 0, 256, 256);
  }
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(12, 12);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(params.arenaSize * 1.6, params.arenaSize * 1.6),
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: biome === 'futuristic_cyber' ? 0.35 : 0.85,
      metalness: biome === 'futuristic_cyber' ? 0.3 : 0.05,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const playerGroup = new THREE.Group();
  const fallbackHero = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.4, 0.9),
    new THREE.MeshStandardMaterial({ color: params.playerColor, roughness: 0.4 }),
  );
  fallbackHero.position.y = 0.7;
  fallbackHero.castShadow = true;
  playerGroup.add(fallbackHero);
  scene.add(playerGroup);

  // Genuine Three.js AnimationMixer + AnimationClip for hero breathing/idle motion
  const heroMixer = new THREE.AnimationMixer(playerGroup);
  const idleTrack = new THREE.VectorKeyframeTrack('.scale', [0, 0.6, 1.2], [1, 1, 1, 1.03, 0.96, 1.03, 1, 1, 1]);
  const idleClip = new THREE.AnimationClip('hero_idle', 1.2, [idleTrack]);
  heroMixer.clipAction(idleClip).play();

  const crystals: THREE.Object3D[] = [];
  const enemies: Array<{ mesh: THREE.Object3D; originX: number; originZ: number; phase: number }> = [];
  const envProps: THREE.Object3D[] = [];
  const particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  let glbTemplates = new Map<string, THREE.Group>();
  let glbLoadedCount = 0;

  const keys = new Set<string>();
  let score = 0;
  let lives = 3;
  let invulnTimer = 0;
  let velocityY = 0;
  let cameraYaw = 0;
  let shakeTimer = 0;
  let remaining = params.timeLimitSeconds;
  let screen: 'menu' | 'play' | 'results' = 'menu';
  let rafId = 0;
  let lastTime = performance.now();
  let destroyed = false;

  // 3D Racing state
  const raceRadius = half * 0.64;
  const totalLaps = 2;
  let carSpeed = 0;
  let carHeading = Math.PI;
  let carDrift = false;
  let carNitro = 70;
  let carNitroActive = false;
  let carNitroTimer = 0;
  let currentLap = 1;
  let nextCheckpointIndex = 1;
  let racePosition = 1;
  let raceProgress = 0;
  const checkpoints: THREE.Object3D[] = [];
  const testRaceInput: { accelerate: boolean; brake: boolean; steer: -1 | 0 | 1; drift: boolean; nitro: boolean } = {
    accelerate: false,
    brake: false,
    steer: 0,
    drift: false,
    nitro: false,
  };

  if (mode === 'racing3d') {
    const raceTouchBtns = document.createElement('div');
    raceTouchBtns.style.cssText = 'position:absolute;bottom:14px;right:14px;display:flex;gap:8px;z-index:15;';
    raceTouchBtns.innerHTML = `
      <button data-rk="shift" style="height:44px;padding:0 12px;border-radius:8px;border:1px solid #a855f7;background:#581c87;color:#f8fafc;font-weight:bold;cursor:pointer">DRIFT</button>
      <button data-rk="n" style="height:44px;padding:0 12px;border-radius:8px;border:1px solid #22d3ee;background:#0369a1;color:#f8fafc;font-weight:bold;cursor:pointer">NITRO</button>
    `;
    wrapper.appendChild(raceTouchBtns);
    raceTouchBtns.querySelectorAll('button[data-rk]').forEach((btn) => {
      const rk = btn.getAttribute('data-rk')!;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.add(rk); });
      btn.addEventListener('pointerup', () => keys.delete(rk));
      btn.addEventListener('pointerleave', () => keys.delete(rk));
    });
  }

  // Bind touch controls
  touchPad.querySelectorAll('button[data-k]').forEach((btn) => {
    const k = btn.getAttribute('data-k')!;
    const down = (e: Event) => {
      e.preventDefault();
      keys.add(k);
    };
    const up = () => keys.delete(k);
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
  });

  // Pointer drag camera yaw
  let dragging = false;
  let lastPointerX = 0;
  const onPointerDown = (e: PointerEvent) => {
    if (e.target === renderer.domElement) {
      dragging = true;
      lastPointerX = e.clientX;
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    cameraYaw -= (e.clientX - lastPointerX) * 0.008;
    lastPointerX = e.clientX;
  };
  const onPointerUp = () => {
    dragging = false;
  };
  wrapper.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  function spawnBurst(pos: THREE.Vector3, colorHex: string): void {
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 6, 6),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      p.position.copy(pos);
      scene.add(p);
      const angle = (Math.PI * 2 * i) / 10;
      particles.push({
        mesh: p,
        vel: new THREE.Vector3(Math.cos(angle) * 3.5, 2.5 + (i % 3), Math.sin(angle) * 3.5),
        life: 0.55,
      });
    }
  }

  function applyHeroModel(): void {
    const heroGlb = glbTemplates.get('hero-3d');
    if (!heroGlb) return;
    playerGroup.clear();
    playerGroup.add(heroGlb.clone());
  }

  function spawnEntities(): void {
    for (const c of crystals) scene.remove(c);
    for (const e of enemies) scene.remove(e.mesh);
    for (const p of envProps) scene.remove(p);
    for (const cp of checkpoints) scene.remove(cp);
    crystals.length = 0;
    enemies.length = 0;
    envProps.length = 0;
    checkpoints.length = 0;

    if (mode === 'racing3d') {
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4;
        const arch = new THREE.Group();
        const pillarMat = new THREE.MeshStandardMaterial({
          color: i === 0 ? 0x22d3ee : 0xfacc15,
          emissive: i === 0 ? 0x22d3ee : 0xfacc15,
          emissiveIntensity: 0.4,
        });
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.4), pillarMat);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.4), pillarMat);
        pL.position.set(-3.2, 1.6, 0);
        pR.position.set(3.2, 1.6, 0);
        arch.add(pL, pR);
        arch.position.set(Math.cos(ang) * raceRadius, 0, Math.sin(ang) * raceRadius);
        arch.rotation.y = -ang;
        scene.add(arch);
        checkpoints.push(arch);
      }
    }

    // Environment props around perimeter & landmarks
    const propGlb = glbTemplates.get('env-prop-3d');
    const propCount = 10;
    for (let i = 0; i < propCount; i++) {
      const angle = (Math.PI * 2 * i) / propCount;
      const radius = half - 1.5 - (i % 2) * 2.5;
      const obj: THREE.Object3D = propGlb
        ? propGlb.clone()
        : new THREE.Mesh(
            new THREE.ConeGeometry(0.9, 2.6, 6),
            new THREE.MeshStandardMaterial({ color: biome === 'futuristic_cyber' ? 0x06b6d4 : 0x15803d }),
          );
      obj.position.set(Math.cos(angle) * radius, propGlb ? 0 : 1.3, Math.sin(angle) * radius);
      scene.add(obj);
      envProps.push(obj);
    }

    // Collectibles
    const colGlb = glbTemplates.get('collectible-3d');
    for (let i = 0; i < params.collectibleCount; i++) {
      const obj: THREE.Object3D = colGlb
        ? colGlb.clone()
        : new THREE.Mesh(
            new THREE.OctahedronGeometry(0.55),
            new THREE.MeshStandardMaterial({ color: params.collectibleColor, emissive: params.collectibleColor, emissiveIntensity: 0.25 }),
          );
      // Translucent light beacon above crystal so players can spot objectives
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.22, 4.5, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: params.collectibleColor, transparent: true, opacity: 0.2, side: THREE.DoubleSide }),
      );
      beacon.position.y = 2.4;
      obj.add(beacon);
      obj.position.set(
        (Math.sin(i * 7.3) * 0.5 + 0.5) * (params.arenaSize - 5) - (half - 2.5),
        0.55,
        (Math.cos(i * 4.1) * 0.5 + 0.5) * (params.arenaSize - 5) - (half - 2.5),
      );
      scene.add(obj);
      crystals.push(obj);
    }

    // Enemies / patrolling obstacles
    const enemyGlb = glbTemplates.get('enemy-3d');
    for (let i = 0; i < params.obstacleCount; i++) {
      const obj: THREE.Object3D = enemyGlb
        ? enemyGlb.clone()
        : new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 1.5, 1.1),
            new THREE.MeshStandardMaterial({ color: params.obstacleColor }),
          );
      let ox = (Math.cos(i * 9.1) * 0.5 + 0.5) * (params.arenaSize - 6) - (half - 3);
      const oz = (Math.sin(i * 5.7) * 0.5 + 0.5) * (params.arenaSize - 6) - (half - 3);
      if (Math.hypot(ox, oz) < 3.5) ox += 4.5;
      obj.position.set(ox, enemyGlb ? 0 : 0.75, oz);
      scene.add(obj);
      enemies.push({ mesh: obj, originX: ox, originZ: oz, phase: i * 1.4 });
    }
  }

  function showMenu(): void {
    screen = 'menu';
    overlay.style.display = 'flex';
    const badge = glbLoadedCount > 0 ? `3AGameFactory GLB (${glbLoadedCount} meshes)` : 'Three.js Procedural 3D';
    overlay.innerHTML = `
      <span style="padding:4px 10px;border-radius:999px;background:rgba(245,158,11,0.18);border:1px solid rgba(245,158,11,0.45);color:#fbbf24;font-size:11px;font-weight:700">${biome.replace('_', ' ').toUpperCase()} · ${badge}</span>
      <h2 style="margin:0;font-size:22px">${spec.theme.emoji.icon} ${titleText}</h2>
      <p style="margin:0;opacity:0.82;max-width:300px;font-size:13.5px">${
        mode === 'racing3d'
          ? `W/Up: Accelerate · S/Down: Brake · A/D: Steer · Shift: Drift · N/Space: Nitro. Complete ${totalLaps} laps!`
          : (params.objectiveLabel ?? `WASD / Arrows to move · Space to jump · Drag or Q/E to rotate camera. Collect ${params.collectibleCount} ${collectibleLabel}!`)
      }</p>
      <button id="gf-3d-start" style="padding:12px 26px;border:none;border-radius:8px;background:${spec.theme.palette.primary};color:#fff;font-weight:700;font-size:15px;cursor:pointer">Start 3D Game</button>
    `;
    overlay.querySelector('#gf-3d-start')?.addEventListener('click', startPlay);
  }

  function startPlay(): void {
    screen = 'play';
    score = 0;
    lives = 3;
    invulnTimer = 0;
    velocityY = 0;
    remaining = params.timeLimitSeconds;
    carSpeed = 0;
    carHeading = Math.PI;
    carDrift = false;
    carNitro = 70;
    carNitroActive = false;
    carNitroTimer = 0;
    currentLap = 1;
    nextCheckpointIndex = 1;
    racePosition = 1;
    raceProgress = 0;
    if (mode === 'racing3d') {
      playerGroup.position.set(raceRadius, 0, 0);
      playerGroup.rotation.y = carHeading;
    } else {
      playerGroup.position.set(0, 0, 0);
    }
    applyHeroModel();
    spawnEntities();
    overlay.style.display = 'none';
    audio.unlock();
    audio.play('tap');
    if (spec.audio.music?.enabled) audio.startMusic(spec.audio.music.genre);
    events.emit('game_started', { mechanic: 'prototype3d', biome, glbLoadedCount });
    events.emit('level_started', { level: 1 });
  }

  function finishPlay(won: boolean): void {
    screen = 'results';
    audio.stopMusic();
    audio.play(won ? 'win' : 'lose');
    const best = storage.setBestScore(score);
    events.emit('game_finished', { score, bestScore: best, completed: won });
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <h2 style="margin:0">${won ? 'Quest Complete!' : 'Game Over'}</h2>
      <p style="margin:0;font-size:18px;font-weight:700;color:#fbbf24">Score: ${score}</p>
      <p style="margin:0;opacity:0.8;font-size:13px">Best Score: ${best} · ${glbLoadedCount} GLB assets active</p>
      <button id="gf-3d-replay" style="padding:12px 24px;border:none;border-radius:8px;background:${spec.theme.palette.primary};color:#fff;font-weight:700;font-size:15px;cursor:pointer">Play Again</button>
    `;
    overlay.querySelector('#gf-3d-replay')?.addEventListener('click', () => {
      events.emit('game_replayed', { previousScore: score });
      startPlay();
    });
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === ' ' && screen === 'play' && playerGroup.position.y <= 0.05) {
      velocityY = 7.5;
      audio.play('tap');
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function tick(now: number): void {
    if (destroyed) return;
    const dt = Math.min(0.08, (now - lastTime) / 1000);
    lastTime = now;

    if (screen === 'play') {
      heroMixer.update(dt);
      remaining = Math.max(0, remaining - dt);
      invulnTimer = Math.max(0, invulnTimer - dt);
      shakeTimer = Math.max(0, shakeTimer - dt);

      if (mode === 'racing3d') {
        const accel = keys.has('arrowup') || keys.has('w') || testRaceInput.accelerate;
        const brake = keys.has('arrowdown') || keys.has('s') || testRaceInput.brake;
        const steerL = keys.has('arrowleft') || keys.has('a') || testRaceInput.steer === -1;
        const steerR = keys.has('arrowright') || keys.has('d') || testRaceInput.steer === 1;
        const wantDrift = keys.has('shift') || testRaceInput.drift;
        const wantNitro = keys.has('n') || keys.has(' ') || testRaceInput.nitro;

        if (wantNitro && !carNitroActive && carNitro >= 20) {
          carNitroActive = true;
          carNitroTimer = 1.6;
          carNitro = Math.max(0, carNitro - 20);
          audio.play('tap');
        }
        if (carNitroActive) {
          carNitroTimer -= dt;
          if (carNitroTimer <= 0) carNitroActive = false;
        }

        const topSpeed = carNitroActive ? 32 : 22;
        if (accel) carSpeed = Math.min(topSpeed, carSpeed + 16 * dt);
        else if (brake) carSpeed = Math.max(-6, carSpeed - 24 * dt);
        else carSpeed = Math.max(0, carSpeed - 7 * dt);
        if (carSpeed > topSpeed) carSpeed = Math.max(topSpeed, carSpeed - 12 * dt);

        const steerDir = (steerL ? 1 : 0) - (steerR ? 1 : 0);
        carDrift = wantDrift && Math.abs(carSpeed) > 4;
        const turnRate = carDrift ? 2.4 : 1.55;
        if (Math.abs(carSpeed) > 0.4 || steerDir !== 0) {
          carHeading += steerDir * turnRate * dt;
        }
        if (carDrift) {
          carNitro = Math.min(100, carNitro + 22 * dt);
        }

        playerGroup.position.x += Math.sin(carHeading) * carSpeed * dt;
        playerGroup.position.z += Math.cos(carHeading) * carSpeed * dt;
        playerGroup.rotation.y = carHeading + (carDrift ? steerDir * 0.25 : 0);

        playerGroup.position.x = Math.max(-half + 1.5, Math.min(half - 1.5, playerGroup.position.x));
        playerGroup.position.z = Math.max(-half + 1.5, Math.min(half - 1.5, playerGroup.position.z));
        playerGroup.visible = invulnTimer <= 0 || Math.floor(now / 80) % 2 === 0;

        // Checkpoint & lap progression
        const targetCp = checkpoints[nextCheckpointIndex];
        if (targetCp && Math.hypot(targetCp.position.x - playerGroup.position.x, targetCp.position.z - playerGroup.position.z) < 7.5) {
          score += 100;
          raceProgress += 1;
          audio.play('correct');
          if (nextCheckpointIndex === 0) {
            if (currentLap >= totalLaps) {
              score += 300;
              finishPlay(true);
            } else {
              currentLap += 1;
              nextCheckpointIndex = 1;
            }
          } else {
            nextCheckpointIndex = (nextCheckpointIndex + 1) % checkpoints.length;
          }
        }

        // Collectibles (nitro / boost orbs)
        for (let i = crystals.length - 1; i >= 0; i--) {
          const c = crystals[i]!;
          c.rotation.y += 2.6 * dt;
          if (Math.hypot(c.position.x - playerGroup.position.x, c.position.z - playerGroup.position.z) < 2.2) {
            spawnBurst(c.position, params.collectibleColor);
            scene.remove(c);
            crystals.splice(i, 1);
            carNitro = Math.min(100, carNitro + 30);
            score += 50;
            audio.play('correct');
          }
        }

        // AI rival race cars
        let ahead = 0;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i]!;
          const spd = 0.00075 + (i % 3) * 0.00012;
          const ang = now * spd + e.phase;
          const laneR = raceRadius + ((i % 3) - 1) * 2.2;
          e.mesh.position.x = Math.cos(ang) * laneR;
          e.mesh.position.z = Math.sin(ang) * laneR;
          e.mesh.rotation.y = -ang;
          if (ang > raceProgress * 1.57) ahead += 1;
          if (invulnTimer <= 0 && Math.hypot(e.mesh.position.x - playerGroup.position.x, e.mesh.position.z - playerGroup.position.z) < 1.8) {
            lives -= 1;
            invulnTimer = 1.4;
            carSpeed *= 0.5;
            shakeTimer = 0.25;
            spawnBurst(playerGroup.position, '#ef4444');
            audio.play('wrong');
            if (lives <= 0) {
              finishPlay(false);
              break;
            }
          }
        }
        racePosition = ahead + 1;

        if (screen === 'play' && remaining <= 0) {
          finishPlay(false);
        }
        hud.innerHTML = `<span>🏁 LAP ${currentLap}/${totalLaps} · POS ${racePosition}/${enemies.length + 1}</span><span>${Math.round(Math.abs(carSpeed) * 9)} KM/H · NITRO ${Math.round(carNitro)}% · ♥ ${lives}</span>`;
      } else {
        if (keys.has('q')) cameraYaw += 2.0 * dt;
        if (keys.has('e')) cameraYaw -= 2.0 * dt;

        let moveX = 0;
        let moveZ = 0;
        if (keys.has('arrowleft') || keys.has('a')) moveX -= 1;
        if (keys.has('arrowright') || keys.has('d')) moveX += 1;
        if (keys.has('arrowup') || keys.has('w')) moveZ -= 1;
        if (keys.has('arrowdown') || keys.has('s')) moveZ += 1;

        if (moveX !== 0 || moveZ !== 0) {
          const len = Math.hypot(moveX, moveZ);
          const nx = moveX / len;
          const nz = moveZ / len;
          const sin = Math.sin(cameraYaw);
          const cos = Math.cos(cameraYaw);
          const wx = nx * cos + nz * sin;
          const wz = -nx * sin + nz * cos;
          const speed = 9.5;
          playerGroup.position.x += wx * speed * dt;
          playerGroup.position.z += wz * speed * dt;
          playerGroup.rotation.y = Math.atan2(wx, wz);
          // Subtle walk bob
          playerGroup.position.y = Math.max(playerGroup.position.y, Math.abs(Math.sin(now * 0.014)) * 0.12);
        }

        // Gravity
        velocityY -= 20 * dt;
        playerGroup.position.y += velocityY * dt;
        if (playerGroup.position.y <= 0) {
          playerGroup.position.y = 0;
          velocityY = 0;
        }

        playerGroup.position.x = Math.max(-half + 1, Math.min(half - 1, playerGroup.position.x));
        playerGroup.position.z = Math.max(-half + 1, Math.min(half - 1, playerGroup.position.z));
        playerGroup.visible = invulnTimer <= 0 || Math.floor(now / 80) % 2 === 0;

        // Collectibles animation + pickup
        for (let i = crystals.length - 1; i >= 0; i--) {
          const c = crystals[i]!;
          c.rotation.y += 2.6 * dt;
          c.position.y = 0.45 + Math.sin(now * 0.004 + i) * 0.2;
          if (Math.hypot(c.position.x - playerGroup.position.x, c.position.z - playerGroup.position.z) < 1.55) {
            spawnBurst(c.position, params.collectibleColor);
            scene.remove(c);
            crystals.splice(i, 1);
            score += spec.scoring.pointsPerCorrect;
            audio.play('correct');
          }
        }

        // Enemy patrol / chase / space banking + collision
        for (const e of enemies) {
          const distToPlayer = Math.hypot(e.mesh.position.x - playerGroup.position.x, e.mesh.position.z - playerGroup.position.z);
          if (mode === 'survival' && distToPlayer < 9.5 && distToPlayer > 0.4) {
            const chaseSpeed = 3.2;
            e.mesh.position.x += ((playerGroup.position.x - e.mesh.position.x) / distToPlayer) * chaseSpeed * dt;
            e.mesh.position.z += ((playerGroup.position.z - e.mesh.position.z) / distToPlayer) * chaseSpeed * dt;
          } else if (mode === 'space') {
            const orbitAng = now * 0.0012 + e.phase;
            e.mesh.position.x = e.originX + Math.cos(orbitAng) * 3.0;
            e.mesh.position.z = e.originZ + Math.sin(orbitAng) * 3.0;
            e.mesh.position.y = 0.8 + Math.sin(now * 0.002 + e.phase) * 0.45;
            e.mesh.rotation.y = -orbitAng;
          } else {
            e.mesh.position.x = e.originX + Math.sin(now * 0.0018 + e.phase) * 2.2;
            e.mesh.rotation.y += 1.2 * dt;
          }
          if (
            invulnTimer <= 0 &&
            Math.hypot(e.mesh.position.x - playerGroup.position.x, e.mesh.position.z - playerGroup.position.z) < 1.35 &&
            playerGroup.position.y < 1.2
          ) {
            lives -= 1;
            invulnTimer = 1.4;
            shakeTimer = 0.25;
            spawnBurst(playerGroup.position, '#ef4444');
            audio.play('wrong');
            if (lives <= 0) {
              finishPlay(false);
              break;
            }
          }
        }

        if (screen === 'play' && crystals.length === 0) {
          finishPlay(true);
        } else if (screen === 'play' && remaining <= 0) {
          finishPlay(false);
        }

        hud.innerHTML = `<span>❤️ ${lives} · 💎 ${crystals.length} left</span><span>Score: ${score} · ${Math.ceil(remaining)}s</span>`;
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 9 * dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
      }
    }

    // Third-person smooth camera tracking (chase camera behind car in racing3d)
    const camDist = mode === 'racing3d' ? 8.5 : 11.5;
    const camHeight = mode === 'racing3d' ? 4.2 : 7.5;
    const targetX =
      mode === 'racing3d'
        ? playerGroup.position.x - Math.sin(carHeading) * camDist
        : playerGroup.position.x + Math.sin(cameraYaw) * camDist;
    const targetZ =
      mode === 'racing3d'
        ? playerGroup.position.z - Math.cos(carHeading) * camDist
        : playerGroup.position.z + Math.cos(cameraYaw) * camDist;
    const shakeOffset = shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    camera.position.lerp(new THREE.Vector3(targetX + shakeOffset, camHeight + shakeOffset, targetZ), 0.14);
    camera.lookAt(playerGroup.position.x, 1.0, playerGroup.position.z);

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  const testMode = new URLSearchParams(window.location.search).get('test') === '1';
  if (testMode) {
    setGlobalTestHooks({
      getState: () => ({
        screen,
        mode,
        biome,
        score,
        lives,
        crystalsLeft: crystals.length,
        glbLoadedCount,
        ...(mode === 'racing3d'
          ? {
              carSpeed: Math.round(carSpeed * 9),
              carHeading: Number(carHeading.toFixed(2)),
              drifting: carDrift,
              nitro: Math.round(carNitro),
              nitroActive: carNitroActive,
              currentLap,
              totalLaps,
              checkpointIndex: nextCheckpointIndex,
              position: racePosition,
              opponentsCount: enemies.length,
            }
          : {}),
      }),
      act: (name, arg) => {
        if (name === 'start' && screen === 'menu') startPlay();
        else if (name === 'replay' && screen === 'results') startPlay();
        else if (name === 'accelerate') testRaceInput.accelerate = Boolean(arg ?? true);
        else if (name === 'brake') testRaceInput.brake = Boolean(arg ?? true);
        else if (name === 'steer') testRaceInput.steer = arg === -1 ? -1 : arg === 1 ? 1 : 0;
        else if (name === 'drift') testRaceInput.drift = Boolean(arg ?? true);
        else if (name === 'nitro') testRaceInput.nitro = Boolean(arg ?? true);
      },
      solve: () => {
        if (screen === 'menu') startPlay();
        else if (screen === 'play') {
          score += crystals.length * spec.scoring.pointsPerCorrect;
          crystals.length = 0;
          finishPlay(true);
        }
      },
    });
  }

  // Load any bundled GameFactory-3A GLBs asynchronously before showing start
  void loadGlbMap(spec).then((map) => {
    if (destroyed) return;
    glbTemplates = map;
    glbLoadedCount = map.size;
    applyHeroModel();
    spawnEntities();
    showMenu();
  });

  rafId = requestAnimationFrame(tick);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      audio.stopMusic();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      wrapper.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      events.flush();
    },
  };
}
