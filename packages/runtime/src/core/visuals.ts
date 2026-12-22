import type { GdlSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';

export function hexToInt(hex: string, fallback = 0x3b82f6): number {
  try {
    return Phaser.Display.Color.HexStringToColor(hex).color;
  } catch {
    return fallback;
  }
}

export function ensureSvgTextures(scene: Phaser.Scene, spec: GdlSpec): void {
  const assets = spec.assets ?? [];
  for (const asset of assets) {
    if (!asset.dataUri || !asset.dataUri.startsWith('data:image/')) continue;
    const key = `gf_asset_${asset.id}`;
    if (scene.textures.exists(key)) continue;
    const img = new Image();
    img.onload = () => {
      if (!scene.textures.exists(key)) {
        scene.textures.addImage(key, img);
      }
    };
    img.src = asset.dataUri;
  }
}

export function getArtStyleRadius(artStyle?: string): number {
  if (artStyle === 'pixel') return 4;
  if (artStyle === 'futuristic') return 10;
  if (artStyle === 'minimalist') return 12;
  if (artStyle === 'casual') return 16;
  return 22;
}

export function shakeScreen(scene: Phaser.Scene, intensity = 0.008, durationMs = 150): void {
  scene.cameras.main.shake(durationMs, intensity);
}

export function renderStyledBackground(scene: Phaser.Scene, spec: GdlSpec): void {
  ensureSvgTextures(scene, spec);

  const { width, height } = scene.scale;
  const palette = spec.theme.palette;
  const primaryInt = hexToInt(palette.primary, 0xf97316);
  const accentInt = hexToInt(palette.accent, 0xfacc15);
  const style = spec.theme.backgroundStyle ?? 'gradient';

  if (scene.textures.exists('gf_asset_backdrop')) {
    scene.add.image(width / 2, height / 2, 'gf_asset_backdrop').setDisplaySize(width, height).setAlpha(0.68).setDepth(-11);
  }

  // Soft layered gradient bands + radial spotlight
  scene.add.rectangle(width / 2, height * 0.25, width, height * 0.55, primaryInt, 0.16).setDepth(-10);
  scene.add.rectangle(width / 2, height * 0.78, width, height * 0.48, accentInt, 0.1).setDepth(-10);
  scene.add.circle(width / 2, height * 0.26, Math.min(width, height) * 0.42, primaryInt, 0.12).setDepth(-10);

  if (style === 'starfield' || style === 'particles') {
    for (let i = 0; i < 28; i++) {
      const x = ((i * 73) % Math.max(40, width - 20)) + 10;
      const y = ((i * 137) % Math.max(40, height - 20)) + 10;
      const r = (i % 3) + 1.5;
      const star = scene.add.circle(x, y, r, i % 2 === 0 ? accentInt : 0xffffff, 0.42).setDepth(-9);
      if (spec.theme.animations?.enabled !== false) {
        scene.tweens.add({
          targets: star,
          alpha: 0.1,
          duration: 1200 + (i % 5) * 300,
          yoyo: true,
          repeat: -1,
        });
      }
    }
  } else if (style === 'grid') {
    const gfx = scene.add.graphics().setDepth(-9);
    gfx.lineStyle(1, primaryInt, 0.2);
    for (let x = 0; x <= width; x += 36) {
      gfx.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y <= height; y += 36) {
      gfx.lineBetween(0, y, width, y);
    }
  } else if (style === 'waves') {
    scene.add.circle(width * 0.2, height * 0.92, 175, primaryInt, 0.18).setDepth(-9);
    scene.add.circle(width * 0.85, height * 0.88, 150, accentInt, 0.15).setDepth(-9);
  }
}

export function drawStyledPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill?: number;
    border?: number;
    radius?: number;
    alpha?: number;
    borderAlpha?: number;
    shadow?: boolean;
    depth?: number;
  } = {},
): Phaser.GameObjects.Graphics {
  const radius = opts.radius ?? 18;
  const fill = opts.fill ?? 0x0f172a;
  const border = opts.border ?? 0x475569;
  const alpha = opts.alpha ?? 0.92;
  const borderAlpha = opts.borderAlpha ?? 0.7;
  const left = x - w / 2;
  const top = y - h / 2;

  const gfx = scene.add.graphics().setDepth(opts.depth ?? 1);
  if (opts.shadow !== false) {
    gfx.fillStyle(0x000000, 0.34);
    gfx.fillRoundedRect(left + 2, top + 6, w, h, radius);
  }
  gfx.fillStyle(fill, alpha);
  gfx.fillRoundedRect(left, top, w, h, radius);
  gfx.lineStyle(2, border, borderAlpha);
  gfx.strokeRoundedRect(left, top, w, h, radius);
  return gfx;
}

export interface BeveledButtonHandle {
  container: Phaser.GameObjects.Container;
  hitArea: Phaser.GameObjects.Rectangle;
  labelText: Phaser.GameObjects.Text;
  setLabel: (next: string) => void;
  setFill: (nextFill: number, nextBorder?: number) => void;
}

export function drawBeveledButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: {
    fill: number;
    border?: number;
    textColor?: string;
    fontFamily?: string;
    fontSize?: string;
    radius?: number;
    onClick: () => void;
  },
): BeveledButtonHandle {
  const radius = opts.radius ?? Math.min(18, Math.floor(h / 2));
  let currentFill = opts.fill;
  let currentBorder = opts.border ?? 0xffffff;

  const container = scene.add.container(x, y);
  const gfx = scene.add.graphics();

  const paint = (pressed = false) => {
    gfx.clear();
    const dy = pressed ? 2 : 0;
    // Drop shadow
    gfx.fillStyle(0x000000, 0.38);
    gfx.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, radius);
    // Main body
    gfx.fillStyle(currentFill, 1);
    gfx.fillRoundedRect(-w / 2, -h / 2 + dy, w, h, radius);
    // Top gloss highlight
    gfx.fillStyle(0xffffff, 0.16);
    gfx.fillRoundedRect(-w / 2 + 6, -h / 2 + 4 + dy, w - 12, Math.max(8, h * 0.32), Math.max(4, radius - 4));
    // Crisp border
    gfx.lineStyle(2, currentBorder, 0.55);
    gfx.strokeRoundedRect(-w / 2, -h / 2 + dy, w, h, radius);
  };
  paint(false);

  const labelText = scene.add
    .text(0, 0, label, {
      fontFamily: opts.fontFamily ?? 'system-ui, sans-serif',
      fontSize: opts.fontSize ?? '16px',
      fontStyle: 'bold',
      color: opts.textColor ?? '#ffffff',
      align: 'center',
      wordWrap: { width: w - 24 },
    })
    .setOrigin(0.5);

  const hitArea = scene.add
    .rectangle(0, 0, w, h, 0x000000, 0)
    .setInteractive({ useHandCursor: true });

  hitArea.on('pointerover', () => {
    scene.tweens.add({ targets: container, scaleX: 1.03, scaleY: 1.03, duration: 90, ease: 'Quad.easeOut' });
  });
  hitArea.on('pointerout', () => {
    paint(false);
    scene.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 90, ease: 'Quad.easeOut' });
  });
  hitArea.on('pointerdown', () => {
    paint(true);
    scene.tweens.add({ targets: container, scaleX: 0.97, scaleY: 0.97, duration: 70 });
    opts.onClick();
  });
  hitArea.on('pointerup', () => {
    paint(false);
    scene.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 90 });
  });

  container.add([gfx, labelText, hitArea]);

  return {
    container,
    hitArea,
    labelText,
    setLabel: (next: string) => labelText.setText(next),
    setFill: (nextFill: number, nextBorder?: number) => {
      currentFill = nextFill;
      if (nextBorder !== undefined) currentBorder = nextBorder;
      paint(false);
    },
  };
}

export function burstParticles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  colorHex: string,
  count = 12,
): void {
  const colorInt = hexToInt(colorHex, 0xfacc15);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.15;
    const dist = 26 + (i % 4) * 14;
    const p = scene.add.circle(x, y, (i % 3) + 2.5, i % 2 === 0 ? colorInt : 0xffffff, 0.95).setDepth(85);
    scene.tweens.add({
      targets: p,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      alpha: 0,
      scale: 0.2,
      duration: 450 + (i % 3) * 100,
      ease: 'Cubic.easeOut',
      onComplete: () => p.destroy(),
    });
  }
}

export function fadeSceneTransition(
  scene: Phaser.Scene,
  targetSceneKey: string,
  durationMs = 160,
): void {
  scene.cameras.main.fadeOut(durationMs, 2, 6, 23);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(targetSceneKey);
  });
}

export function addIdleFloatTween(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, enabled = true): void {
  if (!enabled) return;
  scene.tweens.add({
    targets: target,
    y: '-=6',
    duration: 1400,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  });
}

export function spawnScorePopup(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = '#4ade80',
): void {
  const popup = scene.add
    .text(x, y, text, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color,
    })
    .setOrigin(0.5)
    .setDepth(80);
  scene.tweens.add({
    targets: popup,
    y: y - 42,
    alpha: 0,
    duration: 750,
    ease: 'Cubic.easeOut',
    onComplete: () => popup.destroy(),
  });
}

export function playLandingDust(scene: Phaser.Scene, x: number, y: number, color = '#e2e8f0'): void {
  const tint = hexToInt(color, 0xe2e8f0);
  for (let i = 0; i < 4; i++) {
    const dir = i < 2 ? -1 : 1;
    const dot = scene.add.circle(x + dir * (4 + i * 3), y + 14, 3.5, tint, 0.7).setDepth(12);
    scene.tweens.add({
      targets: dot,
      x: dot.x + dir * (12 + i * 4),
      y: dot.y - 6,
      alpha: 0,
      scale: 0.4,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}
