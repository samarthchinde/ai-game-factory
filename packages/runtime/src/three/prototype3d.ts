import type { Prototype3DSpec } from '@ai-game-factory/gdl';
import * as THREE from 'three';
import { ProceduralAudio } from '../core/audio.js';
import { EventBus } from '../core/events.js';
import { GameStorage } from '../core/storage.js';
import { setGlobalTestHooks } from '../scenes/session.js';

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
  const half = params.arenaSize / 2;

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
    'position:absolute;top:10px;left:12px;right:12px;display:flex;justify-content:space-between;color:#f8fafc;font-family:sans-serif;font-size:14px;font-weight:bold;pointer-events:none;z-index:10;';
  wrapper.appendChild(hud);

  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(15,23,42,0.8);color:#f8fafc;font-family:sans-serif;z-index:20;gap:12px;text-align:center;padding:16px;';
  wrapper.appendChild(overlay);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(spec.theme.palette.background);

  const width = wrapper.clientWidth || 360;
  const height = wrapper.clientHeight || 640;
  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 200);
  camera.position.set(0, 14, 16);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  wrapper.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
  dirLight.position.set(10, 20, 12);
  scene.add(dirLight);

  const grid = new THREE.GridHelper(params.arenaSize, 12, 0x38bdf8, 0x334155);
  scene.add(grid);

  const playerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.4, 1.4),
    new THREE.MeshStandardMaterial({ color: params.playerColor }),
  );
  playerMesh.position.set(0, 0.7, 0);
  scene.add(playerMesh);

  const crystals: THREE.Mesh[] = [];
  const obstacles: THREE.Mesh[] = [];
  const keys = new Set<string>();
  let score = 0;
  let remaining = params.timeLimitSeconds;
  let screen: 'menu' | 'play' | 'results' = 'menu';
  let rafId = 0;
  let lastTime = performance.now();

  function spawnEntities(): void {
    for (const c of crystals) scene.remove(c);
    for (const o of obstacles) scene.remove(o);
    crystals.length = 0;
    obstacles.length = 0;

    for (let i = 0; i < params.collectibleCount; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65),
        new THREE.MeshStandardMaterial({ color: params.collectibleColor }),
      );
      m.position.set(
        ((Math.sin(i * 7.3) * 0.5 + 0.5) * (params.arenaSize - 4)) - (half - 2),
        0.8,
        ((Math.cos(i * 4.1) * 0.5 + 0.5) * (params.arenaSize - 4)) - (half - 2),
      );
      scene.add(m);
      crystals.push(m);
    }

    for (let i = 0; i < params.obstacleCount; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.2, 1.5),
        new THREE.MeshStandardMaterial({ color: params.obstacleColor }),
      );
      m.position.set(
        ((Math.cos(i * 9.1) * 0.5 + 0.5) * (params.arenaSize - 6)) - (half - 3),
        1.1,
        ((Math.sin(i * 5.7) * 0.5 + 0.5) * (params.arenaSize - 6)) - (half - 3),
      );
      if (m.position.distanceTo(playerMesh.position) < 3) {
        m.position.x += 4;
      }
      scene.add(m);
      obstacles.push(m);
    }
  }

  function showMenu(): void {
    screen = 'menu';
    overlay.style.display = 'flex';
    overlay.innerHTML = `<h2 style="margin:0">${spec.theme.emoji.icon} 3D Crystal Collector</h2><p style="margin:0;opacity:0.8">WASD / Arrow keys to move. Collect all crystals!</p><button id="gf-3d-start" style="padding:12px 24px;border:none;border-radius:8px;background:${spec.theme.palette.primary};color:#fff;font-weight:bold;font-size:16px;cursor:pointer">Start 3D Game</button>`;
    overlay.querySelector('#gf-3d-start')?.addEventListener('click', startPlay);
  }

  function startPlay(): void {
    screen = 'play';
    score = 0;
    remaining = params.timeLimitSeconds;
    playerMesh.position.set(0, 0.7, 0);
    spawnEntities();
    overlay.style.display = 'none';
    audio.unlock();
    audio.play('tap');
    if (spec.audio.music?.enabled) audio.startMusic(spec.audio.music.genre);
    events.emit('game_started', { mechanic: 'prototype3d' });
    events.emit('level_started', { level: 1 });
  }

  function finishPlay(won: boolean): void {
    screen = 'results';
    audio.stopMusic();
    audio.play(won ? 'win' : 'lose');
    const best = storage.setBestScore(score);
    events.emit('game_finished', { score, bestScore: best, completed: won });
    overlay.style.display = 'flex';
    overlay.innerHTML = `<h2 style="margin:0">${won ? 'All Crystals Collected!' : 'Game Over'}</h2><p style="margin:0">Score: ${score} · Best: ${best}</p><button id="gf-3d-replay" style="padding:12px 24px;border:none;border-radius:8px;background:${spec.theme.palette.primary};color:#fff;font-weight:bold;font-size:16px;cursor:pointer">Play Again</button>`;
    overlay.querySelector('#gf-3d-replay')?.addEventListener('click', () => {
      events.emit('game_replayed', { previousScore: score });
      startPlay();
    });
  }

  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function tick(now: number): void {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    if (screen === 'play') {
      remaining = Math.max(0, remaining - dt);
      const speed = 10;
      if (keys.has('arrowleft') || keys.has('a')) playerMesh.position.x -= speed * dt;
      if (keys.has('arrowright') || keys.has('d')) playerMesh.position.x += speed * dt;
      if (keys.has('arrowup') || keys.has('w')) playerMesh.position.z -= speed * dt;
      if (keys.has('arrowdown') || keys.has('s')) playerMesh.position.z += speed * dt;

      playerMesh.position.x = Math.max(-half + 1, Math.min(half - 1, playerMesh.position.x));
      playerMesh.position.z = Math.max(-half + 1, Math.min(half - 1, playerMesh.position.z));

      for (let i = crystals.length - 1; i >= 0; i--) {
        const c = crystals[i]!;
        c.rotation.y += 2.5 * dt;
        if (c.position.distanceTo(playerMesh.position) < 1.6) {
          scene.remove(c);
          crystals.splice(i, 1);
          score += spec.scoring.pointsPerCorrect;
          audio.play('correct');
        }
      }

      for (const o of obstacles) {
        if (o.position.distanceTo(playerMesh.position) < 1.45) {
          finishPlay(false);
          break;
        }
      }

      if (screen === 'play' && crystals.length === 0) {
        finishPlay(true);
      } else if (screen === 'play' && remaining <= 0) {
        finishPlay(false);
      }

      hud.innerHTML = `<span>Crystals left: ${crystals.length}</span><span>Score: ${score} · ${Math.ceil(remaining)}s</span>`;
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  const testMode = new URLSearchParams(window.location.search).get('test') === '1';
  if (testMode) {
    setGlobalTestHooks({
      getState: () => ({ screen, score, crystalsLeft: crystals.length }),
      act: (name) => {
        if (name === 'start' && screen === 'menu') startPlay();
        if (name === 'replay' && screen === 'results') startPlay();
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

  showMenu();
  rafId = requestAnimationFrame(tick);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      audio.stopMusic();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.dispose();
      events.flush();
    },
  };
}

