import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import {
  addIdleFloatTween,
  drawBeveledButton,
  drawStyledPanel,
  fadeSceneTransition,
  getArtStyleRadius,
  hexToInt,
  renderStyledBackground,
} from '../core/visuals.js';
import { setGlobalTestHooks, type RuntimeSession } from './session.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    const session = this.registry.get('session') as RuntimeSession;
    const { spec } = session;
    const { width, height } = this.scale;
    const compact = height < 520;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    const accentInt = hexToInt(palette.accent, 0xfacc15);

    this.cameras.main.setBackgroundColor(palette.background);
    this.cameras.main.fadeIn(140, 2, 6, 23);
    renderStyledBackground(this, spec);

    // Hero card container styled per artStyle
    const cardW = Math.min(340, width - 28);
    const radius = getArtStyleRadius(spec.theme.artStyle);
    drawStyledPanel(this, width / 2, 195, cardW, 234, {
      fill: 0x0f172a,
      border: primaryInt,
      alpha: 0.86,
      radius,
      depth: 0,
    });

    // Genre & Art Style pill
    this.add
      .text(
        width / 2,
        82,
        `${spec.mechanic.type.toUpperCase()} · ${(spec.theme.artStyle ?? 'arcade').toUpperCase()}`,
        {
          fontFamily: font,
          fontSize: '11px',
          fontStyle: 'bold',
          color: palette.accent,
        },
      )
      .setOrigin(0.5)
      .setAlpha(0.9)
      .setDepth(2);

    // Hero sprite if available, else emoji icon with idle float animation
    const heroTexKey = this.textures.exists('gf_asset_player')
      ? 'gf_asset_player'
      : 'gf_asset_hero-sprite';
    if (this.textures.exists(heroTexKey)) {
      const heroSprite = this.add.sprite(width / 2, 122, heroTexKey).setDisplaySize(68, 68).setDepth(2);
      if (heroTexKey === 'gf_asset_player' && this.anims.exists('player_idle')) {
        heroSprite.play('player_idle');
      }
      addIdleFloatTween(this, heroSprite, spec.theme.animations?.enabled !== false);
    } else {
      const iconObj = this.add
        .text(width / 2, 122, spec.theme.emoji.icon, { fontSize: '54px' })
        .setOrigin(0.5)
        .setDepth(2);
      addIdleFloatTween(this, iconObj, spec.theme.animations?.enabled !== false);
    }

    // Title
    const title = resolveLocalizedText(spec.identity.title, session.locale);
    this.add
      .text(width / 2, 190, title, {
        fontFamily: font,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f8fafc',
        align: 'center',
        wordWrap: { width: cardW - 32 },
      })
      .setOrigin(0.5)
      .setDepth(2);

    // Description
    const desc = resolveLocalizedText(spec.identity.description, session.locale);
    this.add
      .text(width / 2, 246, desc, {
        fontFamily: font,
        fontSize: '14px',
        color: '#cbd5e1',
        align: 'center',
        wordWrap: { width: cardW - 40 },
      })
      .setOrigin(0.5)
      .setAlpha(0.95)
      .setDepth(2);

    // Best score if any
    if (session.bestScore > 0) {
      const bestLabel = getUiString('bestScore', session.locale, spec.strings);
      this.add
        .text(width / 2, 290, `★ ${bestLabel}: ${session.bestScore}`, {
          fontFamily: font,
          fontSize: '14px',
          fontStyle: 'bold',
          color: palette.accent,
        })
        .setOrigin(0.5)
        .setDepth(2);
    }

    const startGame = (instant = false) => {
      session.audio.unlock();
      session.audio.play('tap');
      const musicGenre = spec.audio.music?.enabled ? spec.audio.music.genre : 'none';
      if (musicGenre !== 'none') {
        session.audio.startMusic(musicGenre);
      }
      session.events.emit('game_started', { mechanic: spec.mechanic.type, locale: session.locale });
      if (instant || session.testMode) {
        this.scene.start('PlayScene');
      } else {
        fadeSceneTransition(this, 'PlayScene', 140);
      }
    };

    // Start button (>= 48px touch target)
    drawBeveledButton(this, width / 2, compact ? 350 : 366, 232, 54, getUiString('start', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontFamily: font,
      fontSize: '18px',
      onClick: () => startGame(false),
    });

    // Sound toggle
    const soundLabel = () =>
      getUiString(session.audio.isMuted() ? 'soundOff' : 'soundOn', session.locale, spec.strings);
    const soundBtn = drawBeveledButton(this, width / 2, compact ? 414 : 436, 200, 48, soundLabel(), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontFamily: font,
      fontSize: '14px',
      onClick: () => {
        const next = !session.audio.isMuted();
        session.audio.setMuted(next);
        session.storage.setMuted(next);
        soundBtn.setLabel(soundLabel());
      },
    });

    // Language switcher if > 1 locale
    if (spec.identity.locales.length > 1) {
      const langLabel = getUiString('language', session.locale, spec.strings);
      drawBeveledButton(
        this,
        width / 2,
        498,
        200,
        48,
        `${langLabel}: ${session.locale.toUpperCase()}`,
        {
          fill: 0x1e293b,
          border: 0x64748b,
          textColor: '#f8fafc',
          fontFamily: font,
          fontSize: '14px',
          onClick: () => {
            const locales = spec.identity.locales;
            const idx = locales.indexOf(session.locale);
            const nextLocale = locales[(idx + 1) % locales.length] ?? 'en';
            session.locale = nextLocale;
            session.storage.setLocale(nextLocale);
            this.scene.restart();
          },
        },
      );
    }

    if (session.testMode) {
      setGlobalTestHooks({
        getState: () => ({
          screen: 'menu',
          locale: session.locale,
          canvasWidth: width,
          canvasHeight: height,
          startButton: { x: width / 2, y: compact ? 350 : 366 },
        }),
        act: (name) => {
          if (name === 'start') startGame(true);
        },
        solve: () => {
          startGame(true);
        },
      });
    }
  }
}
