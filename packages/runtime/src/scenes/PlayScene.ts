import Phaser from 'phaser';
import { getUiString } from '../core/i18n.js';
import { renderStyledBackground } from '../core/visuals.js';
import { createMechanic } from '../mechanics/registry.js';
import type { MechanicInstance } from '../mechanics/types.js';
import { setGlobalTestHooks, type RuntimeSession } from './session.js';

export class PlayScene extends Phaser.Scene {
  private mechanic: MechanicInstance | null = null;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private pausedState = false;
  private visibilityHandler: (() => void) | null = null;

  constructor() {
    super({ key: 'PlayScene' });
  }

  create(): void {
    const session = this.registry.get('session') as RuntimeSession;
    const { spec } = session;
    const { width, height } = this.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    this.pausedState = false;

    this.cameras.main.setBackgroundColor(palette.background);
    renderStyledBackground(this, spec);

    // Input abstraction wiring
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      session.audio.unlock();
      session.input.mapPointerTap(pointer.x, pointer.y);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) {
        session.input.mapPointerMove(pointer.x, pointer.y);
      }
    });
    this.input.keyboard?.on('keydown', (evt: KeyboardEvent) => {
      if (evt.key === 'Escape' || evt.key.toLowerCase() === 'p') {
        this.togglePause(session);
        return;
      }
      session.input.mapKeyboardKey(evt.key);
    });

    // Auto-pause on tab hidden
    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.hidden && !this.pausedState) {
          this.setPaused(true, session);
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    // Create mechanic
    const mechanic = createMechanic(spec.mechanic.type);
    this.mechanic = mechanic;
    mechanic.create(this, {
      spec,
      locale: session.locale,
      storage: session.storage,
      events: session.events,
      audio: session.audio,
      input: session.input,
      platform: session.platform,
      onFinish: (result) => {
        session.lastScore = result.score;
        session.bestScore = session.storage.setBestScore(result.score);
        void session.platform.submitScore(result.score);
        session.events.emit('game_finished', {
          score: result.score,
          bestScore: session.bestScore,
          completed: result.completed,
          ...(result.props ?? {}),
        });
        this.scene.start('ResultsScene');
      },
    });

    // Pause button (>= 48x48 touch target)
    const pauseBtn = this.add
      .rectangle(width - 28, 28, 48, 48, 0x1e293b, 0.85)
      .setStrokeStyle(1, 0x475569)
      .setInteractive({ useHandCursor: true })
      .setDepth(50);
    this.add
      .text(width - 28, 28, '⏸', { fontSize: '18px' })
      .setOrigin(0.5)
      .setDepth(51);
    pauseBtn.on('pointerdown', () => this.togglePause(session));

    // Pause overlay
    this.pauseOverlay = this.add.container(0, 0).setDepth(100).setVisible(false);
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.72).setInteractive();
    const title = this.add
      .text(width / 2, 220, getUiString('paused', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;
    const resumeBtn = this.add
      .rectangle(width / 2, 300, 200, 52, primaryInt)
      .setInteractive({ useHandCursor: true });
    const resumeTxt = this.add
      .text(width / 2, 300, getUiString('resume', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    resumeBtn.on('pointerdown', () => this.setPaused(false, session));

    const menuBtn = this.add
      .rectangle(width / 2, 370, 200, 50, 0x334155)
      .setInteractive({ useHandCursor: true });
    const menuTxt = this.add
      .text(width / 2, 370, getUiString('menu', session.locale, spec.strings), {
        fontFamily: font,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    menuBtn.on('pointerdown', () => {
      this.setPaused(false, session);
      this.scene.start('MenuScene');
    });

    this.pauseOverlay.add([dim, title, resumeBtn, resumeTxt, menuBtn, menuTxt]);

    if (session.testMode) {
      const mHooks = mechanic.getTestHooks();
      setGlobalTestHooks({
        getState: () => ({
          screen: 'play',
          paused: this.pausedState,
          ...mHooks.getState(),
        }),
        act: (name, arg) => {
          if (name === 'pause') {
            this.setPaused(true, session);
          } else if (name === 'resume') {
            this.setPaused(false, session);
          } else {
            mHooks.act(name, arg);
          }
        },
        solve: () => mHooks.solve(),
      });
    }

    this.events.once('shutdown', () => {
      if (this.visibilityHandler && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.visibilityHandler);
        this.visibilityHandler = null;
      }
      this.mechanic?.destroy();
      this.mechanic = null;
    });
  }

  private togglePause(session: RuntimeSession): void {
    this.setPaused(!this.pausedState, session);
  }

  private setPaused(paused: boolean, session: RuntimeSession): void {
    if (this.pausedState === paused) return;
    this.pausedState = paused;
    this.pauseOverlay?.setVisible(paused);
    if (paused) {
      session.audio.stopMusic();
      session.platform.pause();
      session.events.emit('game_paused', {});
    } else {
      const musicGenre = session.spec.audio.music?.enabled ? session.spec.audio.music.genre : 'none';
      if (musicGenre !== 'none') {
        session.audio.startMusic(musicGenre);
      }
      session.platform.resume();
      session.events.emit('game_resumed', {});
    }
  }
}

