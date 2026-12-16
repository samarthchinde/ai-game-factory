import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import { addIdleFloatTween, renderStyledBackground } from '../core/visuals.js';
import { setGlobalTestHooks, type RuntimeSession } from './session.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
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

    // Emoji icon with idle float animation
    const iconObj = this.add
      .text(width / 2, 110, spec.theme.emoji.icon, {
        fontSize: '56px',
      })
      .setOrigin(0.5);
    addIdleFloatTween(this, iconObj, spec.theme.animations?.enabled !== false);

    // Title
    const title = resolveLocalizedText(spec.identity.title, session.locale);
    this.add
      .text(width / 2, 185, title, {
        fontFamily: font,
        fontSize: '26px',
        fontStyle: 'bold',
        color: palette.text,
        align: 'center',
        wordWrap: { width: width - 48 },
      })
      .setOrigin(0.5);

    // Description
    const desc = resolveLocalizedText(spec.identity.description, session.locale);
    this.add
      .text(width / 2, 245, desc, {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
        align: 'center',
        wordWrap: { width: width - 56 },
      })
      .setOrigin(0.5)
      .setAlpha(0.85);

    // Best score if any
    if (session.bestScore > 0) {
      const bestLabel = getUiString('bestScore', session.locale, spec.strings);
      this.add
        .text(width / 2, 305, `${bestLabel}: ${session.bestScore}`, {
          fontFamily: font,
          fontSize: '14px',
          color: palette.accent,
        })
        .setOrigin(0.5);
    }

    // Start button (>= 48px touch target)
    const startBtn = this.add
      .rectangle(width / 2, 368, 220, 54, primaryInt)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(width / 2, 368, getUiString('start', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const startGame = () => {
      session.audio.unlock();
      session.audio.play('tap');
      const musicGenre = spec.audio.music?.enabled ? spec.audio.music.genre : 'none';
      if (musicGenre !== 'none') {
        session.audio.startMusic(musicGenre);
      }
      session.events.emit('game_started', { mechanic: spec.mechanic.type, locale: session.locale });
      this.scene.start('PlayScene');
    };
    startBtn.on('pointerdown', startGame);

    // Sound toggle
    const soundLabel = () =>
      getUiString(session.audio.isMuted() ? 'soundOff' : 'soundOn', session.locale, spec.strings);
    const soundBtn = this.add
      .rectangle(width / 2, 438, 190, 48, 0x1e293b)
      .setStrokeStyle(1, 0x475569)
      .setInteractive({ useHandCursor: true });
    const soundTxt = this.add
      .text(width / 2, 438, soundLabel(), {
        fontFamily: font,
        fontSize: '14px',
        color: palette.text,
      })
      .setOrigin(0.5);
    soundBtn.on('pointerdown', () => {
      const next = !session.audio.isMuted();
      session.audio.setMuted(next);
      session.storage.setMuted(next);
      soundTxt.setText(soundLabel());
    });

    // Language switcher if > 1 locale
    if (spec.identity.locales.length > 1) {
      const langLabel = getUiString('language', session.locale, spec.strings);
      const langBtn = this.add
        .rectangle(width / 2, 500, 190, 48, 0x1e293b)
        .setStrokeStyle(1, 0x475569)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(width / 2, 500, `${langLabel}: ${session.locale.toUpperCase()}`, {
          fontFamily: font,
          fontSize: '14px',
          color: palette.text,
        })
        .setOrigin(0.5);
      langBtn.on('pointerdown', () => {
        const locales = spec.identity.locales;
        const idx = locales.indexOf(session.locale);
        const nextLocale = locales[(idx + 1) % locales.length] ?? 'en';
        session.locale = nextLocale;
        session.storage.setLocale(nextLocale);
        this.scene.restart();
      });
    }

    if (session.testMode) {
      setGlobalTestHooks({
        getState: () => ({ screen: 'menu', locale: session.locale }),
        act: (name) => {
          if (name === 'start') startGame();
        },
        solve: () => {
          startGame();
        },
      });
    }
  }
}

