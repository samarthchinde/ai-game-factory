import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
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
    const { width } = this.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    const accentInt = hexToInt(palette.accent, 0xfacc15);

    this.cameras.main.setBackgroundColor(palette.background);
    this.cameras.main.fadeIn(140, 2, 6, 23);
    renderStyledBackground(this, spec);
    session.audio.stopMusic();

    const cardW = Math.min(340, width - 28);
    drawStyledPanel(this, width / 2, 198, cardW, 224, {
      fill: 0x0f172a,
      border: accentInt,
      alpha: 0.88,
      radius: 22,
      depth: 0,
    });

    const resIcon = this.add
      .text(width / 2, 120, spec.theme.emoji.icon, { fontSize: '52px' })
      .setOrigin(0.5)
      .setDepth(2);
    addIdleFloatTween(this, resIcon, spec.theme.animations?.enabled !== false);

    if (spec.theme.animations?.enabled !== false && session.lastScore > 0) {
      burstParticles(this, width / 2, 120, palette.accent, 14);
    }

    this.add
      .text(width / 2, 182, getUiString('resultsTitle', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '22px',
        fontStyle: 'bold',
        color: palette.text,
      })
      .setOrigin(0.5)
      .setDepth(2);

    const scoreLabel = getUiString('score', session.locale, spec.strings);
    const bestLabel = getUiString('bestScore', session.locale, spec.strings);

    this.add
      .text(width / 2, 236, `${scoreLabel}: ${session.lastScore}`, {
        fontFamily: font,
        fontSize: '28px',
        fontStyle: 'bold',
        color: palette.accent,
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(width / 2, 276, `★ ${bestLabel}: ${session.bestScore}`, {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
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

    // Replay button (>= 48px)
    drawBeveledButton(this, width / 2, 360, 232, 52, getUiString('playAgain', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontFamily: font,
      fontSize: '17px',
      onClick: () => doReplay(false),
    });

    // Share button (>= 48px)
    const shareBtn = drawBeveledButton(this, width / 2, 428, 232, 48, getUiString('share', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: palette.text,
      fontFamily: font,
      fontSize: '15px',
      onClick: async () => {
        const shareText = resolveLocalizedText(spec.social.shareText, session.locale);
        const ok = await session.platform.share(`${shareText} (${session.lastScore})`);
        if (ok) {
          shareBtn.setLabel(getUiString('copied', session.locale, spec.strings));
        }
      },
    });

    // Back to Menu button (>= 48px)
    drawBeveledButton(this, width / 2, 492, 232, 48, getUiString('menu', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: palette.text,
      fontFamily: font,
      fontSize: '15px',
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
