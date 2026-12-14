import type { MatchSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import { getUiString } from '../core/i18n.js';
import {
  clearMismatchedSelection,
  createMatchState,
  selectMatchCard,
  type MatchState,
} from '../core/match-logic.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createMatchMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: MatchState | null = null;
  let container: Phaser.GameObjects.Container | null = null;
  let flipBackTimer: Phaser.Time.TimerEvent | null = null;

  function render(): void {
    if (!sceneRef || !ctxRef || !state || !container) return;
    container.removeAll(true);

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as MatchSpec;
    const { width, height } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;
    const accentInt = Phaser.Display.Color.HexStringToColor(palette.accent).color;

    if (state.finished) {
      ctx.audio.play('win');
      ctx.onFinish({
        score: state.score,
        completed: true,
        props: { moves: state.moves, matchedPairs: state.matchedPairs },
      });
      return;
    }

    const scoreLabel = getUiString('score', ctx.locale, spec.strings);
    container.add([
      scene.add.text(20, 62, `Pairs: ${state.matchedPairs}/${state.totalPairs} · Moves: ${state.moves}`, {
        fontFamily: font,
        fontSize: '13px',
        color: palette.text,
      }).setOrigin(0, 0.5),
      scene.add.text(width - 20, 62, `${scoreLabel}: ${state.score}`, {
        fontFamily: font,
        fontSize: '14px',
        fontStyle: 'bold',
        color: palette.accent,
      }).setOrigin(1, 0.5),
    ]);

    const total = state.cards.length;
    const cols = total <= 8 ? 2 : total <= 12 ? 3 : 4;
    const rows = Math.ceil(total / cols);
    const padX = 16;
    const topY = 96;
    const availW = width - padX * 2;
    const availH = height - topY - 24;
    const gap = 8;
    const cardW = Math.floor((availW - gap * (cols - 1)) / cols);
    const cardH = Math.max(48, Math.min(110, Math.floor((availH - gap * (rows - 1)) / rows)));

    state.cards.forEach((card, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (cardW + gap) + cardW / 2;
      const y = topY + row * (cardH + gap) + cardH / 2;
      const isSelected = state!.selectedUids.includes(card.uid);
      const showFace = card.flipped || card.matched;

      const fill = card.matched ? 0x14532d : showFace ? 0x1e293b : 0x334155;
      const stroke = card.matched ? 0x22c55e : isSelected ? accentInt : primaryInt;

      const rect = scene.add
        .rectangle(x, y, cardW, cardH, fill)
        .setStrokeStyle(2, stroke)
        .setInteractive({ useHandCursor: true });

      const label = scene.add
        .text(x, y, showFace ? card.text : '?', {
          fontFamily: font,
          fontSize: showFace ? '13px' : '22px',
          color: palette.text,
          align: 'center',
          wordWrap: { width: cardW - 10 },
        })
        .setOrigin(0.5);

      rect.on('pointerdown', () => handleSelect(card.uid));
      container?.add([rect, label]);
    });
  }

  function handleSelect(uid: number): void {
    if (!state || !ctxRef || !sceneRef || state.finished) return;
    const spec = ctxRef.spec as MatchSpec;
    const res = selectMatchCard(state, spec, uid);
    state = res.state;

    if (res.matchedNow) {
      ctxRef.audio.play('correct');
      ctxRef.events.emit('level_completed', { level: state.matchedPairs, moves: state.moves });
      render();
    } else if (res.mismatchNow) {
      ctxRef.audio.play('wrong');
      render();
      flipBackTimer?.remove(false);
      flipBackTimer = sceneRef.time.delayedCall(650, () => {
        if (!state) return;
        state = clearMismatchedSelection(state);
        render();
      });
    } else {
      ctxRef.audio.play('tap');
      render();
    }
  }

  return {
    id: 'match',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      state = createMatchState(ctx.spec as MatchSpec, ctx.locale, true);
      ctx.events.emit('level_started', { level: 1, totalPairs: state.totalPairs });
      container = scene.add.container(0, 0);
      render();
    },
    destroy() {
      flipBackTimer?.remove(false);
      container?.destroy(true);
      sceneRef = null;
      ctxRef = null;
      state = null;
      container = null;
    },
    getTestHooks(): GameTestHooks {
      return {
        getState: () => ({
          mechanic: 'match',
          matchedPairs: state?.matchedPairs ?? 0,
          totalPairs: state?.totalPairs ?? 0,
          score: state?.score ?? 0,
          finished: state?.finished ?? false,
        }),
        act: (name, arg) => {
          if (name === 'select' && typeof arg === 'number') handleSelect(arg);
        },
        solve: () => {
          if (!state || state.finished) return;
          const unmatched = state.cards.find((c) => !c.matched);
          if (!unmatched) return;
          const partner = state.cards.find(
            (c) => !c.matched && c.pairIndex === unmatched.pairIndex && c.uid !== unmatched.uid,
          );
          if (partner) {
            handleSelect(unmatched.uid);
            handleSelect(partner.uid);
          }
        },
      };
    },
  };
}

