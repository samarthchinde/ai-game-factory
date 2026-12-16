import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import { addIdleFloatTween, renderStyledBackground } from '../core/visuals.js';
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
    const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;

    this.cameras.main.setBackgroundColor(palette.background);
    renderStyledBackground(this, spec);
    session.audio.stopMusic();

    const resIcon = this.add
      .text(width / 2, 110, spec.theme.emoji.icon, { fontSize: '52px' })
      .setOrigin(0.5);
    addIdleFloatTween(this, resIcon, spec.theme.animations?.enabled !== false);

    this.add
      .text(width / 2, 178, getUiString('resultsTitle', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '24px',
        fontStyle: 'bold',
        color: palette.text,
      })
      .setOrigin(0.5);

    const scoreLabel = getUiString('score', session.locale, spec.strings);
    const bestLabel = getUiString('bestScore', session.locale, spec.strings);

    this.add
      .text(width / 2, 240, `${scoreLabel}: ${session.lastScore}`, {
        fontFamily: font,
        fontSize: '28px',
        fontStyle: 'bold',
        color: palette.accent,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 282, `${bestLabel}: ${session.bestScore}`, {
        fontFamily: font,
        fontSize: '16px',
        color: palette.text,
      })
      .setOrigin(0.5);

    // Replay button (>= 48px)
    const replayBtn = this.add
      .rectangle(width / 2, 360, 220, 52, primaryInt)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(width / 2, 360, getUiString('playAgain', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const doReplay = () => {
      session.audio.play('tap');
      session.events.emit('game_replayed', { previousScore: session.lastScore });
      this.scene.start('PlayScene');
    };
    replayBtn.on('pointerdown', doReplay);

    // Share button (>= 48px)
    const shareBtn = this.add
      .rectangle(width / 2, 428, 220, 48, 0x1e293b)
      .setStrokeStyle(1, 0x475569)
      .setInteractive({ useHandCursor: true });
    const shareTxt = this.add
      .text(width / 2, 428, getUiString('share', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
      })
      .setOrigin(0.5);
    shareBtn.on('pointerdown', async () => {
      const shareText = resolveLocalizedText(spec.social.shareText, session.locale);
      const ok = await session.platform.share(`${shareText} (${session.lastScore})`);
      if (ok) {
        shareTxt.setText(getUiString('copied', session.locale, spec.strings));
      }
    });

    // Back to Menu button (>= 48px)
    const menuBtn = this.add
      .rectangle(width / 2, 492, 220, 48, 0x1e293b)
      .setStrokeStyle(1, 0x475569)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(width / 2, 492, getUiString('menu', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
      })
      .setOrigin(0.5);
    menuBtn.on('pointerdown', () => {
      this.scene.start('MenuScene');
    });

    if (session.testMode) {
      setGlobalTestHooks({
        getState: () => ({
          screen: 'results',
          score: session.lastScore,
          bestScore: session.bestScore,
        }),
        act: (name) => {
          if (name === 'replay') doReplay();
          if (name === 'menu') this.scene.start('MenuScene');
        },
        solve: () => undefined,
      });
    }
  }
}

