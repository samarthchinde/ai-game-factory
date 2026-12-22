import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import { computeResponsiveLayout } from '../core/ui-config.js';
import {
  addIdleFloatTween,
  burstParticles,
  drawBeveledButton,
  drawStyledPanel,
  fadeSceneTransition,
  hexToInt,
  renderStyledBackground,
} from '../core/visuals.js';
import { setGlobalTestHooks, type RuntimeSession } from './session.js';

export class ResultsScene extends Phaser.Scene {
  constructor() {
    super({ key: 'ResultsScene' });
  }

  create(): void {
    const session = this.registry.get('session') as RuntimeSession;
    const { spec } = session;
    const { width, height } = this.scale;
    const layout = computeResponsiveLayout(width, height);
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    const accentInt = hexToInt(palette.accent, 0xfacc15);
    const isVictory = session.lastCompleted !== false;

    this.cameras.main.setBackgroundColor(palette.background);
    this.cameras.main.fadeIn(140, 2, 6, 23);
    renderStyledBackground(this, spec);
    session.audio.stopMusic();

    drawStyledPanel(this, width / 2, layout.cardY, layout.cardWidth, layout.cardHeight, {
      fill: 0x0f172a,
      border: isVictory ? accentInt : 0xef4444,
      alpha: 0.9,
      radius: 22,
      depth: 0,
    });

    const cardTop = layout.cardY - layout.cardHeight / 2;
    const resIcon = this.add
      .text(width / 2, cardTop + 44, isVictory ? spec.theme.emoji.icon : '💥', { fontSize: '46px' })
      .setOrigin(0.5)
      .setDepth(2);
    addIdleFloatTween(this, resIcon, spec.theme.animations?.enabled !== false);

    if (spec.theme.animations?.enabled !== false && isVictory && session.lastScore > 0) {
      burstParticles(this, width / 2, cardTop + 44, palette.accent, 14);
    }

    const heading = isVictory
      ? getUiString('resultsTitle', session.locale, spec.strings)
      : getUiString('gameOver', session.locale, spec.strings);
    this.add
      .text(width / 2, cardTop + 98, heading, {
        fontFamily: font,
        fontSize: layout.compact ? '20px' : '22px',
        fontStyle: 'bold',
        color: isVictory ? '#f8fafc' : '#fca5a5',
      })
      .setOrigin(0.5)
      .setDepth(2);

    const scoreLabel = getUiString('score', session.locale, spec.strings);
    const bestLabel = getUiString('bestScore', session.locale, spec.strings);

    this.add
      .text(width / 2, cardTop + 144, `${scoreLabel}: ${session.lastScore}`, {
        fontFamily: font,
        fontSize: '26px',
        fontStyle: 'bold',
        color: palette.accent,
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(width / 2, cardTop + 182, `★ ${bestLabel}: ${session.bestScore}`, {
        fontFamily: font,
        fontSize: '14px',
        color: '#cbd5e1',
      })
      .setOrigin(0.5)
      .setDepth(2);

    const doReplay = (instant = false) => {
      session.audio.play('tap');
      session.events.emit('game_replayed', { previousScore: session.lastScore });
      if (instant || session.testMode) {
        this.scene.start('PlayScene');
      } else {
        fadeSceneTransition(this, 'PlayScene', 140);
      }
    };

    const btnY1 = layout.firstButtonY;
    const btnY2 = btnY1 + layout.buttonHeight + layout.buttonGap;
    const btnY3 = btnY2 + layout.buttonHeight + layout.buttonGap;

    drawBeveledButton(this, width / 2, btnY1, layout.buttonWidth, layout.buttonHeight + 4, getUiString('playAgain', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontFamily: font,
      fontSize: '16px',
      onClick: () => doReplay(false),
    });

    const shareBtn = drawBeveledButton(this, width / 2, btnY2, layout.buttonWidth, layout.buttonHeight, getUiString('share', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontFamily: font,
      fontSize: '14px',
      onClick: async () => {
        const shareText = resolveLocalizedText(spec.social.shareText, session.locale);
        const ok = await session.platform.share(`${shareText} (${session.lastScore})`);
        if (ok) {
          shareBtn.setLabel(getUiString('copied', session.locale, spec.strings));
        }
      },
    });

    drawBeveledButton(this, width / 2, btnY3, layout.buttonWidth, layout.buttonHeight, getUiString('menu', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontFamily: font,
      fontSize: '14px',
      onClick: () => {
        if (session.testMode) {
          this.scene.start('MenuScene');
        } else {
          fadeSceneTransition(this, 'MenuScene', 140);
        }
      },
    });

    if (session.testMode) {
      setGlobalTestHooks({
        getState: () => ({
          screen: 'results',
          victory: isVictory,
          score: session.lastScore,
          bestScore: session.bestScore,
        }),
        act: (name) => {
          if (name === 'replay') doReplay(true);
          if (name === 'menu') this.scene.start('MenuScene');
        },
        solve: () => undefined,
      });
    }
  }
}
