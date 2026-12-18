import type { RaceSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  createRaceState,
  stepRace,
  type RaceInput,
  type RaceState,
} from '../core/race-logic.js';
import { hexToInt, shakeScreen } from '../core/visuals.js';
import type { MechanicContext, MechanicInstance } from './types.js';

function createRaceCarTexture(
  scene: Phaser.Scene,
  key: string,
  bodyColor: string,
  accentColor: string,
): void {
  if (scene.textures.exists(key)) return;
  const canvasTex = scene.textures.createCanvas(key, 64, 96);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();

  // Tires
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(4, 14, 12, 22);
  ctx.fillRect(48, 14, 12, 22);
  ctx.fillRect(4, 60, 12, 24);
  ctx.fillRect(48, 60, 12, 24);

  // Main aerodynamic chassis
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.lineTo(50, 22);
  ctx.lineTo(52, 76);
  ctx.lineTo(44, 88);
  ctx.lineTo(20, 88);
  ctx.lineTo(12, 76);
  ctx.lineTo(14, 22);
  ctx.closePath();
  ctx.fill();

  // Racing stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(28, 10, 8, 72);

  // Cockpit canopy
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.roundRect(21, 32, 22, 26, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(24, 35, 6, 16);

  // Rear wing spoiler
  ctx.fillStyle = accentColor;
  ctx.fillRect(10, 82, 44, 9);

  // Headlights & taillights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(16, 14, 8, 5);
  ctx.fillRect(40, 14, 8, 5);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(16, 88, 9, 4);
  ctx.fillRect(39, 88, 9, 4);

  canvasTex.refresh();
}

function createBarrierTexture(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const canvasTex = scene.textures.createCanvas(key, 64, 28);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 64, 28);
  ctx.fillStyle = '#f8fafc';
  for (let x = 0; x < 64; x += 16) {
    ctx.fillRect(x, 0, 8, 28);
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, 62, 26);
  canvasTex.refresh();
}

function createBoostPadTexture(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const canvasTex = scene.textures.createCanvas(key, 56, 40);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
  ctx.fillRect(0, 0, 56, 40);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, 32);
  ctx.lineTo(28, 16);
  ctx.lineTo(46, 32);
  ctx.moveTo(10, 20);
  ctx.lineTo(28, 4);
  ctx.lineTo(46, 20);
  ctx.stroke();
  canvasTex.refresh();
}

export function createRaceMechanic(): MechanicInstance {
  let state!: RaceState;
  let ctxRef!: MechanicContext;
  let sceneRef: Phaser.Scene | null = null;
  let updateHandler: ((time: number, delta: number) => void) | null = null;
  let roadGfx!: Phaser.GameObjects.Graphics;
  let fxGfx!: Phaser.GameObjects.Graphics;
  let playerCar!: Phaser.GameObjects.Image;
  const opponentSprites = new Map<number, Phaser.GameObjects.Image>();
  const hazardSprites = new Map<number, Phaser.GameObjects.Image>();
  const padSprites = new Map<number, Phaser.GameObjects.Image>();

  let hudTopText!: Phaser.GameObjects.Text;
  let hudStatsText!: Phaser.GameObjects.Text;
  let speedText!: Phaser.GameObjects.Text;
  let nitroBarFill!: Phaser.GameObjects.Rectangle;
  let bannerText!: Phaser.GameObjects.Text;

  let cursors: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
  let keyW: Phaser.Input.Keyboard.Key | undefined;
  let keyA: Phaser.Input.Keyboard.Key | undefined;
  let keyS: Phaser.Input.Keyboard.Key | undefined;
  let keyD: Phaser.Input.Keyboard.Key | undefined;
  let keyShift: Phaser.Input.Keyboard.Key | undefined;
  let keySpace: Phaser.Input.Keyboard.Key | undefined;
  let keyN: Phaser.Input.Keyboard.Key | undefined;

  const touchState = {
    steer: 0 as -1 | 0 | 1,
    drift: false,
    nitro: false,
    brake: false,
    accelerate: false,
  };
  const forcedTestInput: Partial<RaceInput> = {};

  function projectRoad(
    scene: Phaser.Scene,
    relDist: number,
    normX: number,
  ): { x: number; y: number; scale: number; visible: boolean } {
    const { width, height } = scene.scale;
    const horizonY = Math.round(height * 0.22);
    const roadBottomY = height - 24;
    const maxView = 420;
    if (relDist < -25 || relDist > maxView) {
      return { x: width / 2, y: horizonY, scale: 0.2, visible: false };
    }
    const t = 1 - Math.max(0, Math.min(1, relDist / maxView));
    const perspective = Math.pow(t, 1.35);
    const y = horizonY + perspective * (roadBottomY - horizonY);
    const roadHalfW = width * (0.09 + perspective * 0.34);
    const curveShift = state.curve * (1 - perspective) * (width * 0.26);
    const x = width / 2 + curveShift + normX * roadHalfW;
    const scale = 0.24 + perspective * 0.72;
    return { x, y, scale, visible: true };
  }

  return {
    id: 'race',
    create(scene: Phaser.Scene, ctx: MechanicContext) {
      ctxRef = ctx;
      const spec = ctx.spec as RaceSpec;
      state = createRaceState(spec.mechanic.params);
      const { width, height } = scene.scale;
      const isLandscape = width > height;

      createRaceCarTexture(scene, 'gf_car_player', spec.theme.palette.primary, spec.theme.palette.accent);
      createRaceCarTexture(scene, 'gf_car_opp_0', '#ef4444', '#fde047');
      createRaceCarTexture(scene, 'gf_car_opp_1', '#a855f7', '#38bdf8');
      createRaceCarTexture(scene, 'gf_car_opp_2', '#22c55e', '#f8fafc');
      createBarrierTexture(scene, 'gf_race_barrier');
      createBoostPadTexture(scene, 'gf_race_pad');

      roadGfx = scene.add.graphics().setDepth(0);
      fxGfx = scene.add.graphics().setDepth(12);

      const playerY = height - (isLandscape ? 68 : 112);
      playerCar = scene.add.image(width / 2, playerY, 'gf_car_player').setDepth(15).setScale(isLandscape ? 0.78 : 0.7);

      // HUD
      scene.add.rectangle(width / 2, 26, width - 20, 42, 0x020617, 0.82).setStrokeStyle(1.5, hexToInt(spec.theme.palette.primary)).setDepth(30);
      hudTopText = scene.add
        .text(20, 16, '', {
          fontFamily: spec.theme.fontFamily,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setDepth(31);
      hudStatsText = scene.add
        .text(width - 66, 16, '', {
          fontFamily: spec.theme.fontFamily,
          fontSize: '14px',
          fontStyle: 'bold',
          color: spec.theme.palette.accent,
        })
        .setOrigin(1, 0)
        .setDepth(31);

      // Speedometer + Nitro gauge
      const meterX = isLandscape ? width - 115 : width - 92;
      const meterY = isLandscape ? height - 102 : height - 135;
      scene.add.rectangle(meterX, meterY, 152, 54, 0x020617, 0.82).setStrokeStyle(1, 0x334155).setDepth(30);
      speedText = scene.add
        .text(meterX - 66, meterY - 19, '0 KM/H', {
          fontFamily: spec.theme.fontFamily,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#38bdf8',
        })
        .setDepth(31);
      scene.add.text(meterX - 66, meterY + 4, 'NITRO', { fontSize: '10px', fontStyle: 'bold', color: '#94a3b8' }).setDepth(31);
      scene.add.rectangle(meterX + 16, meterY + 11, 86, 10, 0x1e293b).setDepth(31);
      nitroBarFill = scene.add.rectangle(meterX - 27, meterY + 11, 86, 10, 0x22d3ee).setOrigin(0, 0.5).setDepth(32);

      bannerText = scene.add
        .text(width / 2, height * 0.36, 'TRACK 1: NEON EXPRESSWAY', {
          fontFamily: spec.theme.fontFamily,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#facc15',
          stroke: '#020617',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(40);
      scene.tweens.add({ targets: bannerText, alpha: 0, delay: 1400, duration: 500 });

      // Mobile / Touch Controls (always accessible on touch & clickable on desktop)
      const btnY = height - 34;
      const mkBtn = (bx: number, by: number, bw: number, label: string, color: number, onDown: () => void, onUp: () => void) => {
        const bg = scene.add.rectangle(bx, by, bw, 44, color, 0.78).setStrokeStyle(1.5, 0x94a3b8).setDepth(35).setInteractive({ useHandCursor: true });
        scene.add.text(bx, by, label, { fontSize: '12px', fontStyle: 'bold', color: '#f8fafc' }).setOrigin(0.5).setDepth(36);
        bg.on('pointerdown', () => {
          ctx.audio.unlock();
          onDown();
        });
        bg.on('pointerup', onUp);
        bg.on('pointerout', onUp);
      };

      mkBtn(44, btnY, 54, '◀', 0x0f172a, () => { touchState.steer = -1; }, () => { if (touchState.steer === -1) touchState.steer = 0; });
      mkBtn(106, btnY, 54, '▶', 0x0f172a, () => { touchState.steer = 1; }, () => { if (touchState.steer === 1) touchState.steer = 0; });
      mkBtn(width - 156, btnY, 64, 'DRIFT', 0x7c3aed, () => { touchState.drift = true; }, () => { touchState.drift = false; });
      mkBtn(width - 82, btnY, 68, 'NITRO', 0x0284c7, () => { touchState.nitro = true; }, () => { touchState.nitro = false; });

      // Keyboard
      if (scene.input.keyboard) {
        cursors = scene.input.keyboard.createCursorKeys();
        keyW = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
        keyA = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        keyS = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
        keyD = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
        keyShift = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
        keySpace = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        keyN = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.N);
      }

      ctx.events.emit('level_started', { level: 1, track: state.params.tracks[0]?.name ?? 'Track 1' });

      sceneRef = scene;
      updateHandler = (_time: number, delta: number) => {
      if (state.finished) return;
      const dt = Math.min(0.05, delta / 1000);

      const left = Boolean(cursors?.left?.isDown || keyA?.isDown || touchState.steer === -1 || forcedTestInput.steer === -1);
      const right = Boolean(cursors?.right?.isDown || keyD?.isDown || touchState.steer === 1 || forcedTestInput.steer === 1);
      const up = Boolean(cursors?.up?.isDown || keyW?.isDown || touchState.accelerate || forcedTestInput.accelerate);
      const down = Boolean(cursors?.down?.isDown || keyS?.isDown || touchState.brake || forcedTestInput.brake);
      const drift = Boolean(keyShift?.isDown || keySpace?.isDown || touchState.drift || forcedTestInput.drift);
      const nitro = Boolean(keyN?.isDown || touchState.nitro || forcedTestInput.nitro);

      // Auto-accelerate if user isn't pressing brake and already moving or on touch steer
      const autoGas = up || (!down && (touchState.steer !== 0 || touchState.drift || touchState.nitro));
      const steer: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;

      const ev = stepRace(
        state,
        {
          accelerate: autoGas,
          brake: down,
          steer,
          drift,
          nitro,
        },
        dt,
        ctxRef.spec.scoring.pointsPerCorrect,
      );

      if (ev.collided) {
        ctxRef.audio.play('wrong');
        shakeScreen(scene, 0.014, 180);
      }
      if (ev.collectedPad || ev.driftReleasedBoost) {
        ctxRef.audio.play('correct');
      }
      if (ev.nitroTriggered) {
        ctxRef.audio.play('tap');
      }
      if (ev.lapCompleted) {
        ctxRef.audio.play('correct');
        ctxRef.events.emit('level_completed', { level: state.currentLap - 1, score: state.score });
      }
      if (ev.trackCompleted) {
        const nextTrack = state.params.tracks[state.trackIndex];
        bannerText.setText(`TRACK ${state.trackIndex + 1}: ${(nextTrack?.name ?? 'CIRCUIT').toUpperCase()}`);
        bannerText.setAlpha(1);
        scene.tweens.add({ targets: bannerText, alpha: 0, delay: 1400, duration: 500 });
      }

      // Draw pseudo-3D road
      const { width, height } = scene.scale;
      const horizonY = Math.round(height * 0.22);
      const track = state.params.tracks[state.trackIndex] ?? state.params.tracks[0]!;
      const roadInt = hexToInt(track.roadColor, 0x1e293b);
      const curbInt = hexToInt(track.curbColor, 0x06b6d4);
      const sceneryInt = hexToInt(track.sceneryColor, 0x0f172a);

      roadGfx.clear();
      // Sky & distant horizon
      roadGfx.fillStyle(sceneryInt, 1);
      roadGfx.fillRect(0, horizonY, width, height - horizonY);

      const strips = 26;
      const scrollPhase = (state.distance * 0.08) % 2;
      for (let i = 0; i < strips; i++) {
        const d0 = (i / strips) * 420;
        const d1 = ((i + 1) / strips) * 420;
        const p0L = projectRoad(scene, d0, -1);
        const p0R = projectRoad(scene, d0, 1);
        const p1L = projectRoad(scene, d1, -1);
        const p1R = projectRoad(scene, d1, 1);

        const stripeAlt = Math.floor(i + scrollPhase) % 2 === 0;
        // Road asphalt
        roadGfx.fillStyle(roadInt, 1);
        roadGfx.beginPath();
        roadGfx.moveTo(p0L.x, p0L.y);
        roadGfx.lineTo(p0R.x, p0R.y);
        roadGfx.lineTo(p1R.x, p1R.y);
        roadGfx.lineTo(p1L.x, p1L.y);
        roadGfx.closePath();
        roadGfx.fillPath();

        // Neon curbs
        const curbW0 = Math.max(4, (p0R.x - p0L.x) * 0.055);
        const curbW1 = Math.max(3, (p1R.x - p1L.x) * 0.055);
        roadGfx.fillStyle(stripeAlt ? curbInt : 0xf8fafc, 0.9);
        roadGfx.fillRect(p0L.x - curbW0, p1L.y, curbW0 + 2, Math.max(2, p0L.y - p1L.y + 1));
        roadGfx.fillRect(p0R.x - 2, p1R.y, curbW1 + 2, Math.max(2, p0R.y - p1R.y + 1));

        // Lane dashes
        if (stripeAlt) {
          const mid0 = (p0L.x + p0R.x) / 2;
          const mid1 = (p1L.x + p1R.x) / 2;
          roadGfx.lineStyle(Math.max(1.5, p0L.scale * 3), 0xf8fafc, 0.65);
          roadGfx.lineBetween(mid0, p0L.y, mid1, p1L.y);
        }
      }

      // Update player car
      const playerProj = projectRoad(scene, 14, state.playerX);
      playerCar.setPosition(playerProj.x, playerCar.y);
      playerCar.setRotation(state.carTilt);
      playerCar.setAlpha(state.invulnTimer > 0 && Math.floor(state.invulnTimer * 16) % 2 === 0 ? 0.35 : 1);

      // Drift / Nitro FX
      fxGfx.clear();
      if (state.drifting) {
        fxGfx.fillStyle(0xfacc15, 0.75);
        fxGfx.fillCircle(playerCar.x - 14, playerCar.y + 24, 5);
        fxGfx.fillCircle(playerCar.x + 14, playerCar.y + 24, 5);
      }
      if (state.nitroActive) {
        fxGfx.fillStyle(0x22d3ee, 0.85);
        fxGfx.fillTriangle(playerCar.x - 8, playerCar.y + 26, playerCar.x + 8, playerCar.y + 26, playerCar.x, playerCar.y + 48);
      }

      // Sync opponents
      for (const opp of state.opponents) {
        let sp = opponentSprites.get(opp.id);
        if (!sp) {
          sp = scene.add.image(width / 2, horizonY, `gf_car_opp_${opp.colorIndex % 3}`).setDepth(14);
          opponentSprites.set(opp.id, sp);
        }
        const p = projectRoad(scene, opp.distance - state.distance, opp.x);
        sp.setVisible(p.visible);
        if (p.visible) {
          sp.setPosition(p.x, p.y);
          sp.setScale(p.scale * 0.82);
        }
      }

      // Sync hazards
      for (const h of state.hazards) {
        let sp = hazardSprites.get(h.id);
        if (!sp) {
          sp = scene.add.image(width / 2, horizonY, 'gf_race_barrier').setDepth(10);
          hazardSprites.set(h.id, sp);
        }
        const p = projectRoad(scene, h.distance - state.distance, h.x);
        sp.setVisible(p.visible);
        if (p.visible) {
          sp.setPosition(p.x, p.y);
          sp.setScale(p.scale * 0.85);
        }
      }

      // Sync nitro pads
      for (const pad of state.pads) {
        let sp = padSprites.get(pad.id);
        if (!sp) {
          sp = scene.add.image(width / 2, horizonY, 'gf_race_pad').setDepth(5);
          padSprites.set(pad.id, sp);
        }
        const p = projectRoad(scene, pad.distance - state.distance, pad.x);
        sp.setVisible(!pad.consumed && p.visible);
        if (sp.visible) {
          sp.setPosition(p.x, p.y);
          sp.setScale(p.scale * 0.85);
        }
      }

      // Update HUD
      hudTopText.setText(
        `LAP ${state.currentLap}/${state.params.laps} · POS ${state.position}/${state.opponents.length + 1} · T${state.trackIndex + 1}/${state.params.trackCount}`,
      );
      hudStatsText.setText(`♥ ${state.lives} · ${state.score}`);
      speedText.setText(`${Math.round(state.speed)} KM/H`);
      nitroBarFill.width = Math.max(2, (state.nitro / 100) * 86);
      nitroBarFill.setFillStyle(state.nitroActive ? 0xfacc15 : 0x22d3ee);

      if (ev.finished) {
        ctxRef.audio.play(ev.won ? 'win' : 'lose');
        ctxRef.onFinish({ score: state.score, completed: ev.won });
      }
    };
    scene.events.on('update', updateHandler);
    },

    destroy() {
      if (sceneRef && updateHandler) {
        sceneRef.events.off('update', updateHandler);
      }
      sceneRef = null;
      updateHandler = null;
      opponentSprites.clear();
      hazardSprites.clear();
      padSprites.clear();
    },

    getTestHooks() {
      return {
        getState: () => ({
          mechanic: 'race',
          speed: Math.round(state.speed),
          playerX: Number(state.playerX.toFixed(3)),
          drifting: state.drifting,
          nitro: Math.round(state.nitro),
          nitroActive: state.nitroActive,
          currentLap: state.currentLap,
          totalLaps: state.params.laps,
          trackIndex: state.trackIndex,
          opponentsCount: state.opponents.length,
          position: state.position,
          lives: state.lives,
          score: state.score,
          finished: state.finished,
        }),
        act: (name: string, arg?: unknown) => {
          if (name === 'accelerate') forcedTestInput.accelerate = Boolean(arg ?? true);
          else if (name === 'brake') forcedTestInput.brake = Boolean(arg ?? true);
          else if (name === 'steer') forcedTestInput.steer = arg === -1 ? -1 : arg === 1 ? 1 : 0;
          else if (name === 'drift') forcedTestInput.drift = Boolean(arg ?? true);
          else if (name === 'nitro') forcedTestInput.nitro = Boolean(arg ?? true);
        },
        solve: () => {
          state.score += 450;
          state.finished = true;
          state.won = true;
          ctxRef.onFinish({ score: state.score, completed: true });
        },
      };
    },
  };
}

