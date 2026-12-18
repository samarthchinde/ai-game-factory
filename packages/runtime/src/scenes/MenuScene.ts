import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import { computeResponsiveLayout, resolveUiConfig } from '../core/ui-config.js';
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
    const layout = computeResponsiveLayout(width, height);
    const uiCfg = resolveUiConfig(spec);
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    const accentInt = hexToInt(palette.accent, 0xfacc15);

    this.cameras.main.setBackgroundColor(palette.background);
    this.cameras.main.fadeIn(140, 2, 6, 23);
    renderStyledBackground(this, spec);

    const radius = getArtStyleRadius(spec.theme.artStyle);
    drawStyledPanel(this, width / 2, layout.cardY, layout.cardWidth, layout.cardHeight, {
      fill: 0x0f172a,
      border: primaryInt,
      alpha: 0.88,
      radius,
      depth: 0,
    });

    const cardTop = layout.cardY - layout.cardHeight / 2;

    this.add
      .text(width / 2, cardTop + 16, uiCfg.subtitle, {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: palette.accent,
      })
      .setOrigin(0.5)
      .setAlpha(0.95)
      .setDepth(2);

    const heroTexKey = this.textures.exists('gf_asset_player')
      ? 'gf_asset_player'
      : 'gf_asset_hero-sprite';
    if (this.textures.exists(heroTexKey)) {
      const heroSprite = this.add.sprite(width / 2, cardTop + 54, heroTexKey).setDisplaySize(54, 54).setDepth(2);
      if (heroTexKey === 'gf_asset_player' && this.anims.exists('player_idle')) {
        heroSprite.play('player_idle');
      }
      addIdleFloatTween(this, heroSprite, spec.theme.animations?.enabled !== false);
    } else {
      const iconObj = this.add
        .text(width / 2, cardTop + 54, spec.theme.emoji.icon, { fontSize: '44px' })
        .setOrigin(0.5)
        .setDepth(2);
      addIdleFloatTween(this, iconObj, spec.theme.animations?.enabled !== false);
    }

    const title = resolveLocalizedText(spec.identity.title, session.locale);
    this.add
      .text(width / 2, cardTop + (layout.compact ? 104 : 114), title, {
        fontFamily: font,
        fontSize: layout.compact ? '20px' : '23px',
        fontStyle: 'bold',
        color: '#f8fafc',
        align: 'center',
        wordWrap: { width: layout.cardWidth - 32 },
      })
      .setOrigin(0.5)
      .setDepth(2);

    const desc = resolveLocalizedText(spec.identity.description, session.locale);
    this.add
      .text(width / 2, cardTop + (layout.compact ? 148 : 162), desc, {
        fontFamily: font,
        fontSize: layout.compact ? '12px' : '13px',
        color: '#cbd5e1',
        align: 'center',
        wordWrap: { width: layout.cardWidth - 36 },
      })
      .setOrigin(0.5)
      .setDepth(2);

    if (session.bestScore > 0) {
      const bestLabel = getUiString('bestScore', session.locale, spec.strings);
      this.add
        .text(width / 2, cardTop + layout.cardHeight - 16, `★ ${bestLabel}: ${session.bestScore}`, {
          fontFamily: font,
          fontSize: '13px',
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

    const startBtnY = layout.firstButtonY;
    drawBeveledButton(this, width / 2, startBtnY, layout.buttonWidth, layout.buttonHeight + 4, getUiString('start', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontFamily: font,
      fontSize: '17px',
      onClick: () => startGame(false),
    });

    const rowY = startBtnY + layout.buttonHeight + layout.buttonGap + 2;
    const halfW = Math.floor((layout.buttonWidth - 10) / 2);
    const howX = width / 2 - halfW / 2 - 5;
    const setX = width / 2 + halfW / 2 + 5;

    let howOpen = false;
    let settingsOpen = false;

    const howOverlay = this.add.container(0, 0).setDepth(120).setVisible(false);
    const settingsOverlay = this.add.container(0, 0).setDepth(120).setVisible(false);

    const openHow = () => {
      howOpen = true;
      settingsOpen = false;
      settingsOverlay.setVisible(false);
      howOverlay.setVisible(true);
    };
    const openSettings = () => {
      settingsOpen = true;
      howOpen = false;
      howOverlay.setVisible(false);
      settingsOverlay.setVisible(true);
    };
    const closeOverlays = () => {
      howOpen = false;
      settingsOpen = false;
      howOverlay.setVisible(false);
      settingsOverlay.setVisible(false);
    };

    drawBeveledButton(this, howX, rowY, halfW, layout.buttonHeight, getUiString('howToPlay', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontFamily: font,
      fontSize: '13px',
      onClick: openHow,
    });

    drawBeveledButton(this, setX, rowY, halfW, layout.buttonHeight, getUiString('settings', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontFamily: font,
      fontSize: '13px',
      onClick: openSettings,
    });

    if (spec.identity.locales.length > 1) {
      const langLabel = getUiString('language', session.locale, spec.strings);
      drawBeveledButton(
        this,
        width / 2,
        rowY + layout.buttonHeight + layout.buttonGap,
        layout.buttonWidth,
        layout.buttonHeight,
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

    // Build How to Play overlay
    const modalW = Math.min(340, width - 24);
    const modalH = 260;
    const howDim = this.add.rectangle(width / 2, height / 2, width, height, 0x020617, 0.78).setInteractive();
    const howPanel = drawStyledPanel(this, width / 2, height / 2, modalW, modalH, {
      fill: 0x0f172a,
      border: primaryInt,
      radius: 16,
      depth: 121,
    });
    const howTitle = this.add
      .text(width / 2, height / 2 - 92, getUiString('howToPlay', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);
    const howBody = this.add
      .text(
        width / 2,
        height / 2 - 14,
        `${uiCfg.hud.objectiveText}\n\n${getUiString('controls', session.locale, spec.strings)}:\n${uiCfg.controlsHint}`,
        {
          fontFamily: font,
          fontSize: '13px',
          color: '#cbd5e1',
          align: 'center',
          wordWrap: { width: modalW - 36 },
        },
      )
      .setOrigin(0.5);
    const howClose = drawBeveledButton(this, width / 2, height / 2 + 84, 160, 44, getUiString('close', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontFamily: font,
      fontSize: '14px',
      onClick: closeOverlays,
    });
    howOverlay.add([howDim, howPanel, howTitle, howBody, howClose.container]);

    // Build Settings overlay
    const setDim = this.add.rectangle(width / 2, height / 2, width, height, 0x020617, 0.78).setInteractive();
    const setPanel = drawStyledPanel(this, width / 2, height / 2, modalW, 300, {
      fill: 0x0f172a,
      border: accentInt,
      radius: 16,
      depth: 121,
    });
    const setTitle = this.add
      .text(width / 2, height / 2 - 116, getUiString('settings', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    const musicLabelText = () =>
      `${getUiString('musicVolume', session.locale, spec.strings)}: ${Math.round(session.audio.getMusicVolume() * 100)}%`;
    const sfxLabelText = () =>
      `${getUiString('sfxVolume', session.locale, spec.strings)}: ${Math.round(session.audio.getSfxVolume() * 100)}%`;
    const muteLabelText = () =>
      getUiString(session.audio.isMuted() ? 'soundOff' : 'soundOn', session.locale, spec.strings);

    const musicTxt = this.add
      .text(width / 2, height / 2 - 66, musicLabelText(), { fontFamily: font, fontSize: '14px', color: '#f8fafc' })
      .setOrigin(0.5);
    const sfxTxt = this.add
      .text(width / 2, height / 2 - 16, sfxLabelText(), { fontFamily: font, fontSize: '14px', color: '#f8fafc' })
      .setOrigin(0.5);

    const adjustMusic = (delta: number) => {
      const next = Math.max(0, Math.min(1, Number((session.audio.getMusicVolume() + delta).toFixed(2))));
      session.audio.setMusicVolume(next);
      session.storage.setMusicVolume(next);
      musicTxt.setText(musicLabelText());
    };
    const adjustSfx = (delta: number) => {
      const next = Math.max(0, Math.min(1, Number((session.audio.getSfxVolume() + delta).toFixed(2))));
      session.audio.setSfxVolume(next);
      session.storage.setSfxVolume(next);
      sfxTxt.setText(sfxLabelText());
    };

    const mMinus = drawBeveledButton(this, width / 2 - 104, height / 2 - 66, 44, 36, '-', {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      onClick: () => adjustMusic(-0.2),
    });
    const mPlus = drawBeveledButton(this, width / 2 + 104, height / 2 - 66, 44, 36, '+', {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      onClick: () => adjustMusic(0.2),
    });
    const sMinus = drawBeveledButton(this, width / 2 - 104, height / 2 - 16, 44, 36, '-', {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      onClick: () => adjustSfx(-0.2),
    });
    const sPlus = drawBeveledButton(this, width / 2 + 104, height / 2 - 16, 44, 36, '+', {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      onClick: () => adjustSfx(0.2),
    });

    const muteBtn = drawBeveledButton(this, width / 2 - 68, height / 2 + 44, 126, 44, muteLabelText(), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontSize: '12px',
      onClick: () => {
        const next = !session.audio.isMuted();
        session.audio.setMuted(next);
        session.storage.setMuted(next);
        muteBtn.setLabel(muteLabelText());
      },
    });
    const fsBtn = drawBeveledButton(this, width / 2 + 68, height / 2 + 44, 126, 44, getUiString('fullscreen', session.locale, spec.strings), {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#f8fafc',
      fontSize: '12px',
      onClick: () => {
        if (this.scale.fullscreen.available) {
          this.scale.toggleFullscreen();
        }
      },
    });
    const setClose = drawBeveledButton(this, width / 2, height / 2 + 108, 160, 44, getUiString('close', session.locale, spec.strings), {
      fill: primaryInt,
      border: accentInt,
      fontSize: '14px',
      onClick: closeOverlays,
    });
    settingsOverlay.add([
      setDim,
      setPanel,
      setTitle,
      musicTxt,
      sfxTxt,
      mMinus.container,
      mPlus.container,
      sMinus.container,
      sPlus.container,
      muteBtn.container,
      fsBtn.container,
      setClose.container,
    ]);

    if (session.testMode) {
      setGlobalTestHooks({
        getState: () => ({
          screen: 'menu',
          locale: session.locale,
          canvasWidth: width,
          canvasHeight: height,
          startButton: { x: width / 2, y: startBtnY },
          howToPlayButton: { x: howX, y: rowY },
          settingsButton: { x: setX, y: rowY },
          howToPlayOpen: howOpen,
          settingsOpen,
          muted: session.audio.isMuted(),
          sfxVolume: session.audio.getSfxVolume(),
          musicVolume: session.audio.getMusicVolume(),
        }),
        act: (name) => {
          if (name === 'start') startGame(true);
          if (name === 'openHowToPlay') openHow();
          if (name === 'openSettings') openSettings();
          if (name === 'closeOverlay') closeOverlays();
          if (name === 'toggleMute') {
            const next = !session.audio.isMuted();
            session.audio.setMuted(next);
            session.storage.setMuted(next);
            muteBtn.setLabel(muteLabelText());
          }
          if (name === 'sfxUp') adjustSfx(0.2);
          if (name === 'sfxDown') adjustSfx(-0.2);
          if (name === 'musicUp') adjustMusic(0.2);
          if (name === 'musicDown') adjustMusic(-0.2);
        },
        solve: () => {
          startGame(true);
        },
      });
    }
  }
}
