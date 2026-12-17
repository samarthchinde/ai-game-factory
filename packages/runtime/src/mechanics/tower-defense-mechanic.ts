import type { TowerDefenseSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  createTowerDefenseState,
  placeTowerOnSlot,
  stepTowerDefense,
  type TowerDefenseState,
} from '../core/tower-defense-logic.js';
import { hexToInt, shakeScreen } from '../core/visuals.js';
import type { MechanicContext, MechanicInstance } from './types.js';

export function createTowerDefenseMechanic(): MechanicInstance {
  let state!: TowerDefenseState;
  let ctxRef!: MechanicContext;
  let sceneRef: Phaser.Scene | null = null;
  let updateHandler: ((time: number, delta: number) => void) | null = null;
  let gfx!: Phaser.GameObjects.Graphics;
  let hudText!: Phaser.GameObjects.Text;
  let hintText!: Phaser.GameObjects.Text;
  const laserLines: Array<{ x1: number; y1: number; x2: number; y2: number; ttl: number }> = [];

  return {
    id: 'tower-defense',
    create(scene: Phaser.Scene, ctx: MechanicContext) {
      ctxRef = ctx;
      const spec = ctx.spec as TowerDefenseSpec;
      const { width, height } = scene.scale;
      state = createTowerDefenseState(spec.mechanic.params, width, height);

      gfx = scene.add.graphics().setDepth(5);
      scene.add.rectangle(width / 2, 24, width - 20, 38, 0x020617, 0.84).setStrokeStyle(1.5, hexToInt(spec.theme.palette.primary)).setDepth(20);
      hudText = scene.add.text(20, 15, '', { fontFamily: spec.theme.fontFamily, fontSize: '14px', fontStyle: 'bold', color: '#f8fafc' }).setDepth(21);
      hintText = scene.add
        .text(width / 2, height - 18, `Click/Tap a dashed pad to build a Tower (${state.params.towerCost}g)`, {
          fontFamily: spec.theme.fontFamily,
          fontSize: '12px',
          color: '#cbd5e1',
        })
        .setOrigin(0.5)
        .setDepth(21);

      // Interactive build pads
      for (const slot of state.slots) {
        const hit = scene.add.circle(slot.x, slot.y, 26, 0x000000, 0.01).setDepth(15).setInteractive({ useHandCursor: true });
        hit.on('pointerdown', () => {
          ctx.audio.unlock();
          if (placeTowerOnSlot(state, slot.id)) {
            ctx.audio.play('tap');
          } else {
            ctx.audio.play('wrong');
          }
        });
      }

      sceneRef = scene;
      updateHandler = (_time: number, delta: number) => {
        if (state.finished) return;
        const dt = Math.min(0.05, delta / 1000);
        const ev = stepTowerDefense(state, dt);

        for (const s of ev.shotsFired) {
          laserLines.push({ x1: s.from.x, y1: s.from.y, x2: s.to.x, y2: s.to.y, ttl: 0.12 });
        }
        if (ev.enemyDefeated) ctxRef.audio.play('correct');
        if (ev.baseHit) {
          ctxRef.audio.play('wrong');
          shakeScreen(scene, 0.012, 160);
        }

        const pathCol = hexToInt(spec.mechanic.params.pathColor, 0x334155);
        const towerCol = hexToInt(spec.mechanic.params.towerColor, 0x38bdf8);
        const enemyCol = hexToInt(spec.mechanic.params.enemyColor, 0xef4444);

        gfx.clear();
        // Path
        gfx.lineStyle(32, pathCol, 0.9);
        gfx.beginPath();
        gfx.moveTo(state.path[0]!.x, state.path[0]!.y);
        for (let i = 1; i < state.path.length; i++) {
          gfx.lineTo(state.path[i]!.x, state.path[i]!.y);
        }
        gfx.strokePath();

        // Kingdom Gate
        const end = state.path[state.path.length - 1]!;
        gfx.fillStyle(0xfacc15, 1);
        gfx.fillRoundedRect(end.x - 16, end.y - 22, 28, 44, 6);

        // Slots / Towers
        for (const slot of state.slots) {
          if (slot.hasTower) {
            gfx.fillStyle(towerCol, 1);
            gfx.fillCircle(slot.x, slot.y, 18);
            gfx.lineStyle(2, 0xf8fafc, 0.85);
            gfx.strokeCircle(slot.x, slot.y, 20);
          } else {
            gfx.lineStyle(2, 0x94a3b8, 0.7);
            gfx.strokeCircle(slot.x, slot.y, 18);
          }
        }

        // Enemies + HP bars
        for (const e of state.enemies) {
          gfx.fillStyle(enemyCol, 1);
          gfx.fillCircle(e.x, e.y, 12);
          const hpPct = Math.max(0, e.hp / e.maxHp);
          gfx.fillStyle(0x0f172a, 0.8);
          gfx.fillRect(e.x - 12, e.y - 20, 24, 4);
          gfx.fillStyle(0x22c55e, 1);
          gfx.fillRect(e.x - 12, e.y - 20, 24 * hpPct, 4);
        }

        // Projectiles / lasers
        for (let i = laserLines.length - 1; i >= 0; i--) {
          const l = laserLines[i]!;
          l.ttl -= dt;
          gfx.lineStyle(3, 0x22d3ee, 0.9);
          gfx.lineBetween(l.x1, l.y1, l.x2, l.y2);
          if (l.ttl <= 0) laserLines.splice(i, 1);
        }

        hudText.setText(`WAVE ${state.wave}/${state.params.waves} · GOLD ${state.gold} · ♥ ${state.lives} · SCORE ${state.score}`);
        hintText.setVisible(state.gold >= state.params.towerCost);

        if (ev.finished) {
          ctxRef.audio.play(ev.won ? 'win' : 'lose');
          ctxRef.onFinish({ score: state.score, completed: ev.won });
        }
      };
      scene.events.on('update', updateHandler);
    },
    destroy() {
      if (sceneRef && updateHandler) sceneRef.events.off('update', updateHandler);
      sceneRef = null;
      updateHandler = null;
    },
    getTestHooks() {
      return {
        getState: () => ({
          mechanic: 'tower-defense',
          wave: state.wave,
          gold: state.gold,
          lives: state.lives,
          towersCount: state.slots.filter((s) => s.hasTower).length,
          score: state.score,
          finished: state.finished,
        }),
        act: (name, arg) => {
          if (name === 'build') placeTowerOnSlot(state, Number(arg ?? 2));
        },
        solve: () => {
          state.score += 360;
          state.finished = true;
          state.won = true;
          ctxRef.onFinish({ score: state.score, completed: true });
        },
      };
    },
  };
}

