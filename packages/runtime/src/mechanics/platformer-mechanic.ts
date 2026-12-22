import type { PlatformerSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  applyCharacterAnimation,
  resolveCharacterAnimState,
} from '../core/character-anim.js';
import {
  applyTiledMapToPlatformerState,
  createPlatformerState,
  stepPlatformer,
  type PlatformerState,
} from '../core/platformer-logic.js';
import { formatHudText, resolveUiConfig } from '../core/ui-config.js';
import {
  burstParticles,
  hexToInt,
  playLandingDust,
  shakeScreen,
  spawnScorePopup,
} from '../core/visuals.js';
import type { MechanicContext, MechanicInstance } from './types.js';

export function createPlatformerMechanic(): MechanicInstance {
  let state!: PlatformerState;
  let ctxRef!: MechanicContext;
  let sceneRef: Phaser.Scene | null = null;
  let updateHandler: ((time: number, delta: number) => void) | null = null;
  let gfx!: Phaser.GameObjects.Graphics;
  let hudPanel!: Phaser.GameObjects.Rectangle;
  let hudText!: Phaser.GameObjects.Text;
  let objHudText!: Phaser.GameObjects.Text;
  let resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;
  let cursors: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
  let keyA: Phaser.Input.Keyboard.Key | undefined;
  let keyD: Phaser.Input.Keyboard.Key | undefined;
  let keyW: Phaser.Input.Keyboard.Key | undefined;
  let keySpace: Phaser.Input.Keyboard.Key | undefined;
  let keyAttack: Phaser.Input.Keyboard.Key | undefined;
  let keyJ: Phaser.Input.Keyboard.Key | undefined;

  const touch = { move: 0 as -1 | 0 | 1, jump: false, attack: false };
  const testInput = { move: 0 as -1 | 0 | 1, jump: false, attack: false };

  return {
    id: 'platformer',
    create(scene: Phaser.Scene, ctx: MechanicContext) {
      ctxRef = ctx;
      const spec = ctx.spec as PlatformerSpec;
      const { width, height } = scene.scale;
      state = createPlatformerState(spec.mechanic.params, 1, width, height);

      const tmjCache = scene.cache.tilemap.exists('gf_asset_level_tilemap')
        ? (scene.cache.tilemap.get('gf_asset_level_tilemap') as { data?: Record<string, unknown> } | undefined)
        : undefined;
      const tiledResult = tmjCache?.data
        ? applyTiledMapToPlatformerState(state, tmjCache.data, width, height)
        : { applied: false, tiles: [] };

      gfx = scene.add.graphics().setDepth(5);
      const hasPlayerTex = scene.textures.exists('gf_asset_player');
      const hasCoinTex = scene.textures.exists('gf_asset_collectible');
      const hasEnemyTex = scene.textures.exists('gf_asset_enemy');
      const hasFlyingEnemyTex = scene.textures.exists('gf_asset_secondary_enemy');
      const hasPlatformTex = scene.textures.exists('gf_asset_platform');
      const hasPropTex = scene.textures.exists('gf_asset_prop');

      // Render non-collision Tiled decorative tiles + environmental props
      if (tiledResult.applied) {
        for (const t of tiledResult.tiles) {
          if (t.collision) continue;
          const propSize = Math.max(24, Math.min(t.w, t.h));
          if (hasPropTex) {
            scene.add.image(t.x + t.w / 2, t.y + t.h / 2, 'gf_asset_prop').setDisplaySize(propSize, propSize).setAlpha(0.9).setDepth(3);
          } else {
            scene.add.rectangle(t.x + t.w / 2, t.y + t.h / 2, propSize, propSize, hexToInt(spec.theme.palette.accent), 0.25).setDepth(3);
          }
        }
      } else if (hasPropTex) {
        const groundY = height - 42;
        const propXs = [width * 0.12, width * 0.52, width * 0.88];
        for (const px of propXs) {
          scene.add.image(px, groundY - 22, 'gf_asset_prop').setDisplaySize(44, 44).setAlpha(0.9).setDepth(4);
        }
      }

      const platformTexHeight = hasPlatformTex
        ? (scene.textures.get('gf_asset_platform').getSourceImage()?.height ?? 32)
        : 32;
      let platformTileSprites: Phaser.GameObjects.TileSprite[] = [];
      let coinSprites: Phaser.GameObjects.Image[] = [];
      let enemySprites: Phaser.GameObjects.Image[] = [];

      const rebuildLevelSprites = () => {
        for (const s of platformTileSprites) s.destroy();
        for (const s of coinSprites) s.destroy();
        for (const s of enemySprites) s.destroy();

        platformTileSprites = hasPlatformTex
          ? state.platforms.map((p) => {
              const scale = Math.max(0.12, p.h / Math.max(16, platformTexHeight));
              return scene.add
                .tileSprite(p.x + p.w / 2, p.y + p.h / 2, p.w, p.h, 'gf_asset_platform')
                .setTileScale(scale, scale)
                .setDepth(5);
            })
          : [];
        coinSprites = hasCoinTex
          ? state.coins.map((c) => scene.add.image(c.x, c.y, 'gf_asset_collectible').setDisplaySize(20, 20).setDepth(6))
          : [];
        enemySprites = state.enemies.map((e) => {
          const texKey =
            e.archetype === 'flying' && hasFlyingEnemyTex
              ? 'gf_asset_secondary_enemy'
              : hasEnemyTex
                ? 'gf_asset_enemy'
                : null;
          return texKey
            ? scene.add.image(e.x, e.y, texKey).setDisplaySize(28, 28).setDepth(6)
            : null!;
        }).filter(Boolean);
      };

      rebuildLevelSprites();

      const playerSprite = hasPlayerTex
        ? scene.add.sprite(state.playerX, state.playerY, 'gf_asset_player').setDisplaySize(30, 36).setDepth(7)
        : null;
      const basePlayerScale = playerSprite
        ? { x: playerSprite.scaleX, y: playerSprite.scaleY }
        : { x: 1, y: 1 };
      if (playerSprite && scene.anims.exists('player_idle')) {
        playerSprite.play('player_idle');
      }

      const computeHudMetrics = (w: number) => {
        const isCompact = w < 520;
        const barLeft = 10;
        const pauseReserve = 62; // Pause button occupies [w - 52, w - 4]
        const barWidth = Math.max(140, w - barLeft - pauseReserve);
        const textWidth = Math.max(120, barWidth - 18);
        return { isCompact, barLeft, barWidth, textWidth };
      };

      const m0 = computeHudMetrics(width);
      hudPanel = scene.add
        .rectangle(m0.barLeft + m0.barWidth / 2, 24, m0.barWidth, 38, 0x020617, 0.84)
        .setStrokeStyle(1.5, hexToInt(spec.theme.palette.primary))
        .setDepth(20);
      hudText = scene.add
        .text(m0.barLeft + 10, 12, '', {
          fontFamily: spec.theme.fontFamily,
          fontSize: m0.isCompact ? '12px' : '14px',
          fontStyle: 'bold',
          color: '#f8fafc',
          wordWrap: { width: m0.textWidth, useAdvancedWrap: true },
        })
        .setDepth(21);
      objHudText = scene.add
        .text(m0.barLeft + 10, 30, '', {
          fontFamily: spec.theme.fontFamily,
          fontSize: m0.isCompact ? '11px' : '12px',
          fontStyle: 'bold',
          color: spec.theme.palette.accent,
          wordWrap: { width: m0.textWidth, useAdvancedWrap: true },
        })
        .setDepth(21);

      resizeHandler = (gameSize: Phaser.Structs.Size) => {
        const m = computeHudMetrics(gameSize.width);
        hudText.setFontSize(m.isCompact ? '12px' : '14px');
        hudText.setWordWrapWidth(m.textWidth, true);
        objHudText.setFontSize(m.isCompact ? '11px' : '12px');
        objHudText.setWordWrapWidth(m.textWidth, true);
      };
      scene.scale.on('resize', resizeHandler);

      // Mobile / touch buttons
      const by = height - 26;
      const mkBtn = (bx: number, label: string, col: number, down: () => void, up: () => void) => {
        const b = scene.add.rectangle(bx, by, 56, 36, col, 0.8).setStrokeStyle(1, 0x94a3b8).setDepth(25).setInteractive({ useHandCursor: true });
        scene.add.text(bx, by, label, { fontSize: '12px', fontStyle: 'bold', color: '#f8fafc' }).setOrigin(0.5).setDepth(26);
        b.on('pointerdown', () => { ctx.audio.unlock(); down(); });
        b.on('pointerup', up);
        b.on('pointerout', up);
      };
      mkBtn(42, '◀', 0x0f172a, () => { touch.move = -1; }, () => { if (touch.move === -1) touch.move = 0; });
      mkBtn(104, '▶', 0x0f172a, () => { touch.move = 1; }, () => { if (touch.move === 1) touch.move = 0; });
      if (spec.mechanic.params.combatEnabled) {
        mkBtn(width - 118, 'ATK', 0xd97706, () => { touch.attack = true; }, () => { touch.attack = false; });
      }
      mkBtn(width - 54, 'JUMP', 0x0284c7, () => { touch.jump = true; }, () => { touch.jump = false; });

      if (scene.input.keyboard) {
        cursors = scene.input.keyboard.createCursorKeys();
        keyA = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        keyD = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
        keyW = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
        keySpace = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        keyAttack = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
        keyJ = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J);
      }

      const uiCfg = resolveUiConfig(spec);
      sceneRef = scene;
      updateHandler = (time: number, delta: number) => {
        if (state.finished || scene.time.paused) return;
        const dt = Math.min(0.05, delta / 1000);
        const left = Boolean(cursors?.left?.isDown || keyA?.isDown || touch.move === -1 || testInput.move === -1);
        const right = Boolean(cursors?.right?.isDown || keyD?.isDown || touch.move === 1 || testInput.move === 1);
        const jump = Boolean(cursors?.up?.isDown || keyW?.isDown || keySpace?.isDown || touch.jump || testInput.jump);
        const attack = Boolean(keyAttack?.isDown || keyJ?.isDown || touch.attack || testInput.attack);
        const move: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;

        const ev = stepPlatformer(state, { move, jump, attack }, dt, width, height);
        if (ev.levelCleared) {
          rebuildLevelSprites();
          ctxRef.audio.play('correct');
          spawnScorePopup(scene, width / 2, 72, `LEVEL ${state.level}!`, spec.theme.palette.accent);
        }
        if (ev.jumped) ctxRef.audio.play('jump');
        if (ev.landed && spec.theme.animations?.enabled !== false) {
          playLandingDust(scene, state.playerX, state.playerY, spec.theme.palette.accent);
        }
        if (ev.attacked) ctxRef.audio.play('attack');
        if (ev.collectedCoin) {
          ctxRef.audio.play('collect');
          if (spec.theme.animations?.enabled !== false) {
            burstParticles(scene, state.playerX, state.playerY - 12, spec.theme.palette.accent, 6);
            spawnScorePopup(scene, state.playerX, state.playerY - 24, '+50', spec.theme.palette.accent);
          }
        }
        if (ev.stompedEnemy) {
          ctxRef.audio.play('defeat');
          if (spec.theme.animations?.enabled !== false) {
            burstParticles(scene, state.playerX, state.playerY, spec.mechanic.params.enemyColor, 8);
            spawnScorePopup(scene, state.playerX, state.playerY - 26, '+100', '#4ade80');
          }
        }
        if (ev.hurt) {
          ctxRef.audio.play('hit');
          shakeScreen(scene, 0.012, 150);
        }

        const pCol = hexToInt(spec.mechanic.params.playerColor, 0x38bdf8);
        const eCol = hexToInt(spec.mechanic.params.enemyColor, 0xef4444);
        const platCol = hexToInt(spec.mechanic.params.platformColor, 0x334155);
        const accCol = hexToInt(spec.theme.palette.accent, 0xfacc15);

        gfx.clear();
        // Platforms
        for (let i = 0; i < state.platforms.length; i++) {
          const p = state.platforms[i]!;
          const pt = platformTileSprites[i];
          if (pt) {
            pt.setPosition(p.x + p.w / 2, p.y + p.h / 2);
            pt.setSize(p.w, p.h);
          } else {
            gfx.fillStyle(platCol, 1);
            gfx.fillRoundedRect(p.x, p.y, p.w, p.h, 5);
            gfx.fillStyle(p.vx ? 0xfacc15 : pCol, 0.45);
            gfx.fillRect(p.x, p.y, p.w, 4);
          }
        }
        // Spikes
        for (const s of state.spikes) {
          gfx.fillStyle(0xf43f5e, 1);
          gfx.fillTriangle(s.x - 10, s.y + 8, s.x + 10, s.y + 8, s.x, s.y - 10);
        }
        // Checkpoint flag
        if (state.checkpointX !== undefined && state.checkpointY !== undefined) {
          gfx.fillStyle(0xe2e8f0, 1);
          gfx.fillRect(state.checkpointX - 2, state.checkpointY - 22, 4, 26);
          gfx.fillStyle(state.checkpointReached ? 0x22c55e : 0xf59e0b, 1);
          gfx.fillTriangle(
            state.checkpointX + 2,
            state.checkpointY - 22,
            state.checkpointX + 20,
            state.checkpointY - 15,
            state.checkpointX + 2,
            state.checkpointY - 8,
          );
        }
        // Goal portal (locked vs unlocked indicator)
        if (state.exitUnlocked) {
          gfx.fillStyle(accCol, 0.9);
          gfx.fillCircle(state.goalX, state.goalY, 16);
          gfx.lineStyle(3, 0xffffff, 0.85);
          gfx.strokeCircle(state.goalX, state.goalY, 20);
        } else {
          gfx.fillStyle(0x475569, 0.85);
          gfx.fillCircle(state.goalX, state.goalY, 16);
          gfx.lineStyle(3, 0xef4444, 0.95);
          gfx.strokeCircle(state.goalX, state.goalY, 20);
          gfx.fillStyle(0xef4444, 1);
          gfx.fillRect(state.goalX - 6, state.goalY - 4, 12, 9);
        }
        // Coins & key items
        for (let i = 0; i < state.coins.length; i++) {
          const c = state.coins[i]!;
          const cs = coinSprites[i];
          if (!c.collected && c.isKeyItem) {
            gfx.lineStyle(2, 0x38bdf8, 0.85);
            gfx.strokeCircle(c.x, c.y, 13);
          }
          if (cs) {
            cs.setVisible(!c.collected);
            cs.setPosition(c.x, c.y);
          } else if (!c.collected) {
            gfx.fillStyle(c.isKeyItem ? 0x38bdf8 : accCol, 1);
            gfx.fillCircle(c.x, c.y, c.isKeyItem ? 10 : 8);
          }
        }
        // Enemies
        for (let i = 0; i < state.enemies.length; i++) {
          const e = state.enemies[i]!;
          const es = enemySprites[i];
          if (es) {
            es.setVisible(e.alive);
            es.setPosition(e.x, e.y);
          } else if (e.alive) {
            gfx.fillStyle(eCol, 1);
            gfx.fillRoundedRect(e.x - 14, e.y - 14, 28, 28, 6);
            gfx.fillStyle(0xfef08a, 1);
            gfx.fillRect(e.x - 8, e.y - 6, 5, 5);
            gfx.fillRect(e.x + 3, e.y - 6, 5, 5);
          }
        }
        // Player character + animation state machine
        const playerVisible = state.invulnTimer <= 0 || Math.floor(state.invulnTimer * 14) % 2 === 0;
        const animState = resolveCharacterAnimState({
          grounded: state.grounded,
          vx: state.vx,
          vy: state.vy,
          attacking: (state.attackTimer ?? 0) > 0,
          hurt: (state.hurtTimer ?? 0) > 0,
          dead: state.lives <= 0,
        });
        if ((state.attackTimer ?? 0) > 0) {
          gfx.lineStyle(3, accCol, 0.9);
          const sx = state.playerX + state.facing * 20;
          gfx.strokeCircle(sx, state.playerY, 16);
        }
        if (playerSprite) {
          playerSprite.setVisible(playerVisible);
          playerSprite.setPosition(state.playerX, state.playerY);
          playerSprite.setFlipX(state.facing < 0);
          applyCharacterAnimation(
            scene,
            playerSprite,
            'player',
            animState,
            basePlayerScale,
            time / 1000,
            spec.theme.animations?.design,
          );
        } else if (playerVisible) {
          gfx.fillStyle(pCol, 1);
          gfx.fillRoundedRect(state.playerX - 13, state.playerY - 18, 26, 34, 6);
          gfx.fillStyle(0x0f172a, 1);
          gfx.fillRect(state.playerX + (state.facing > 0 ? 1 : -10), state.playerY - 13, 9, 6);
          gfx.fillStyle(accCol, 1);
          gfx.fillRect(state.playerX - 6, state.playerY - 4, 12, 6);
        }

        const collectedCoins = state.coins.filter((c) => c.collected).length;
        const baseHud = formatHudText(uiCfg.hud, {
          level: state.level,
          maxLevels: state.params.levels,
          lives: state.lives,
          coinsCollected: collectedCoins,
          coinsTotal: state.coins.length,
          score: state.score,
        });
        const objParts = state.objectives
          .filter((o) => o.type !== 'reach_exit')
          .map((o) => {
            const rawLabel = (o.itemType ?? o.name).toUpperCase();
            const label = rawLabel.length > 16 ? `${rawLabel.slice(0, 15)}…` : rawLabel;
            return `${label} ${o.currentCount}/${o.requiredCount}`;
          });
        const objHud =
          state.objectives.length > 0
            ? [...objParts, state.exitUnlocked ? 'GATE OPEN' : 'GATE LOCKED'].join(' · ')
            : '';

        const m = computeHudMetrics(scene.scale.width);
        const combined = objHud ? `${baseHud} · ${objHud}` : baseHud;
        const fitsSingleLine =
          !m.isCompact &&
          scene.scale.width >= 760 &&
          combined.length * 7.6 <= m.textWidth;

        if (fitsSingleLine) {
          hudText.setPosition(m.barLeft + 10, 15);
          hudText.setText(combined);
          objHudText.setVisible(false);
          hudPanel.setPosition(m.barLeft + m.barWidth / 2, 24);
          hudPanel.setSize(m.barWidth, 38);
        } else {
          hudText.setPosition(m.barLeft + 10, 10);
          hudText.setText(baseHud);
          if (objHud) {
            objHudText.setVisible(true);
            objHudText.setPosition(m.barLeft + 10, hudText.y + hudText.height + 3);
            objHudText.setText(objHud);
          } else {
            objHudText.setVisible(false);
          }
          const contentBottom = objHud
            ? objHudText.y + objHudText.height
            : hudText.y + hudText.height;
          const panelH = Math.max(38, Math.min(82, Math.ceil(contentBottom + 6) - 6));
          hudPanel.setPosition(m.barLeft + m.barWidth / 2, 6 + panelH / 2);
          hudPanel.setSize(m.barWidth, panelH);
        }
        if (ev.finished) {
          ctxRef.audio.play(ev.won ? 'win' : 'lose');
          ctxRef.onFinish({ score: state.score, completed: ev.won });
        }
      };
      scene.events.on('update', updateHandler);
    },
    destroy() {
      if (sceneRef && updateHandler) sceneRef.events.off('update', updateHandler);
      if (sceneRef && resizeHandler) sceneRef.scale.off('resize', resizeHandler);
      sceneRef = null;
      updateHandler = null;
      resizeHandler = null;
    },
    getTestHooks() {
      return {
        getState: () => {
          const animState = resolveCharacterAnimState({
            grounded: state.grounded,
            vx: state.vx,
            vy: state.vy,
            attacking: (state.attackTimer ?? 0) > 0,
            hurt: (state.hurtTimer ?? 0) > 0,
            dead: state.lives <= 0,
          });
          const hasSpritesheetAnims = ['idle', 'run', 'jump', 'fall', 'attack', 'hurt', 'death'].some((s) =>
            sceneRef?.anims.exists(`player_${s}`),
          );
          return {
            mechanic: 'platformer',
            level: state.level,
            playerX: Math.round(state.playerX),
            playerY: Math.round(state.playerY),
            vx: Math.round(state.vx),
            vy: Math.round(state.vy),
            grounded: state.grounded,
            lives: state.lives,
            invulnTimer: Number(state.invulnTimer.toFixed(2)),
            score: state.score,
            finished: state.finished,
            won: state.won,
            animState,
            animMode: hasSpritesheetAnims ? 'spritesheet' : 'procedural-fallback',
            aliveEnemies: state.enemies.filter((e) => e.alive).length,
            enemies: state.enemies.map((e) => ({
              id: e.id,
              x: Math.round(e.x),
              y: Math.round(e.y),
              alive: e.alive,
              archetype: e.archetype ?? 'ground_patrol',
              hp: e.hp ?? 1,
            })),
            objectives: state.objectives,
            exitUnlocked: state.exitUnlocked,
            keyItemsCollected: state.coins.filter((c) => c.isKeyItem && c.collected).length,
            checkpointReached: Boolean(state.checkpointReached),
            checkpointX: state.checkpointX,
            checkpointY: state.checkpointY,
            goalX: state.goalX,
            goalY: state.goalY,
            platformCount: state.platforms.length,
            enemyCount: state.enemies.length,
            spikeCount: state.spikes.length,
            coinCount: state.coins.length,
            platforms: state.platforms.map((p) => ({
              x: Math.round(p.x),
              y: Math.round(p.y),
              w: Math.round(p.w),
              moving: Boolean(p.vx),
            })),
          };
        },
        act: (name, arg) => {
          if (name === 'move') testInput.move = arg === -1 ? -1 : arg === 1 ? 1 : 0;
          if (name === 'jump') testInput.jump = Boolean(arg ?? true);
          if (name === 'attack') testInput.attack = Boolean(arg ?? true);
        },
        solve: () => {
          state.score += 300;
          state.finished = true;
          state.won = true;
          ctxRef.onFinish({ score: state.score, completed: true });
        },
      };
    },
  };
}

