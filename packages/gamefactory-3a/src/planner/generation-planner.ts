import type { Prototype3DSpec } from '@ai-game-factory/gdl';
import type { Planned3DAssetTask } from '../types/index.js';

export type ThemeBiome = 'fantasy_forest' | 'futuristic_cyber' | 'cartoon_island' | 'deep_space' | 'race_circuit';

export function detectThemeBiome(spec: Prototype3DSpec, prompt = ''): ThemeBiome {
  if (spec.mechanic.params.biome) return spec.mechanic.params.biome;
  if (spec.mechanic.params.mode === 'space') return 'deep_space';
  if (spec.mechanic.params.mode === 'racing3d') return 'race_circuit';

  const art = spec.theme.artStyle ?? 'casual';
  const text = `${prompt} ${typeof spec.identity.title === 'string' ? spec.identity.title : Object.values(spec.identity.title).join(' ')}`.toLowerCase();

  if (text.includes('space') || text.includes('planet') || text.includes('spaceship') || text.includes('galaxy') || text.includes('starship')) {
    return 'deep_space';
  }
  if (text.includes('race') || text.includes('racing') || text.includes('drift') || text.includes('circuit') || text.includes('grand prix')) {
    return 'race_circuit';
  }
  if (
    art === 'fantasy' ||
    text.includes('fantasy') ||
    text.includes('forest') ||
    text.includes('crystal') ||
    text.includes('magic') ||
    text.includes('dungeon')
  ) {
    return 'fantasy_forest';
  }
  if (
    art === 'futuristic' ||
    art === 'pixel' ||
    text.includes('cyber') ||
    text.includes('sci-fi') ||
    text.includes('neon') ||
    text.includes('robot')
  ) {
    return 'futuristic_cyber';
  }
  return 'cartoon_island';
}

function hexToRgba(hex: string | undefined, fallback: [number, number, number, number]): [number, number, number, number] {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  const r = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const g = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const b = Number.parseInt(hex.slice(5, 7), 16) / 255;
  return [Number(r.toFixed(3)), Number(g.toFixed(3)), Number(b.toFixed(3)), 1];
}

export class GenerationPlanner {
  plan(spec: Prototype3DSpec, prompt = ''): { biome: ThemeBiome; tasks: Planned3DAssetTask[] } {
    const biome = detectThemeBiome(spec, prompt);
    const mode = spec.mechanic.params.mode ?? 'collector';
    const isRacing3d = mode === 'racing3d' || biome === 'race_circuit';
    const isSpace = mode === 'space' || biome === 'deep_space';
    const primaryCol = hexToRgba(spec.theme.palette.primary, [0.22, 0.74, 0.97, 1]);
    const accentCol = hexToRgba(spec.theme.palette.accent, [0.98, 0.75, 0.14, 1]);

    const heroSpec: Record<string, unknown> =
      isSpace
        ? {
            subject: 'star_explorer_ship',
            units: 'metres',
            forward: '+z',
            height_metres: 0.6,
            materials: {
              hull: { baseColor: primaryCol, metallic: 0.7, roughness: 0.25 },
              cockpit: { baseColor: accentCol, metallic: 0.2, roughness: 0.1 },
              thruster: { baseColor: [0.22, 0.74, 0.97, 1], metallic: 0.3, roughness: 0.2 },
            },
            parts: [
              { id: 'fuselage', kind: 'box', size: [0.7, 0.42, 1.9], at: [0, 0.5, 0], material: 'hull', chamfer: 0.1 },
              { id: 'wing_l', kind: 'box', size: [1.1, 0.08, 0.7], at: [-0.8, 0.45, -0.1], material: 'hull' },
              { id: 'wing_r', kind: 'box', size: [1.1, 0.08, 0.7], at: [0.8, 0.45, -0.1], material: 'hull' },
              { id: 'canopy', kind: 'sphere', size: [0.46, 0.32, 0.68], at: [0, 0.72, 0.2], material: 'cockpit' },
              { id: 'engine_l', kind: 'cylinder', size: [0.24, 0.45, 0.24], at: [-0.28, 0.48, -1.0], rotation: [90, 0, 0], material: 'thruster' },
              { id: 'engine_r', kind: 'cylinder', size: [0.24, 0.45, 0.24], at: [0.28, 0.48, -1.0], rotation: [90, 0, 0], material: 'thruster' },
            ],
          }
        : isRacing3d
          ? {
              subject: 'turbo_gt_racer',
              units: 'metres',
              forward: '+z',
              height_metres: 0.86,
              materials: {
                chassis: { baseColor: primaryCol, metallic: 0.7, roughness: 0.22 },
                spoiler: { baseColor: accentCol, metallic: 0.4, roughness: 0.3 },
                tire: { baseColor: [0.1, 0.12, 0.15, 1], metallic: 0.1, roughness: 0.85 },
              },
              parts: [
                { id: 'body', kind: 'box', size: [1.15, 0.42, 2.2], at: [0, 0.36, 0], material: 'chassis', chamfer: 0.08 },
                { id: 'cabin', kind: 'box', size: [0.78, 0.34, 0.9], at: [0, 0.7, -0.05], material: 'spoiler', chamfer: 0.06 },
                { id: 'wing', kind: 'box', size: [1.22, 0.12, 0.34], at: [0, 0.84, -0.95], material: 'spoiler' },
                { id: 'wheel_fl', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [-0.62, 0.22, 0.68], rotation: [0, 0, 90], material: 'tire' },
                { id: 'wheel_fr', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [0.62, 0.22, 0.68], rotation: [0, 0, 90], material: 'tire' },
                { id: 'wheel_rl', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [-0.62, 0.22, -0.68], rotation: [0, 0, 90], material: 'tire' },
                { id: 'wheel_rr', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [0.62, 0.22, -0.68], rotation: [0, 0, 90], material: 'tire' },
              ],
            }
          : biome === 'futuristic_cyber'
        ? {
            subject: 'cyber_scout_bot',
            units: 'metres',
            forward: '+z',
            height_metres: 1.8,
            materials: {
              chassis: { baseColor: primaryCol, metallic: 0.75, roughness: 0.25 },
              visor: { baseColor: accentCol, metallic: 0.2, roughness: 0.1 },
              trim: { baseColor: [0.15, 0.18, 0.24, 1], metallic: 0.6, roughness: 0.4 },
            },
            parts: [
              { id: 'boots', kind: 'box', size: [0.5, 0.45, 0.34], at: [0, 0.225, 0], material: 'trim' },
              { id: 'torso', kind: 'box', size: [0.58, 0.72, 0.38], at: [0, 0.81, 0], material: 'chassis', chamfer: 0.08 },
              { id: 'arm_l', kind: 'box', size: [0.18, 0.54, 0.2], at: [-0.42, 0.84, 0], material: 'trim', chamfer: 0.04 },
              { id: 'arm_r', kind: 'box', size: [0.18, 0.54, 0.2], at: [0.42, 0.84, 0], material: 'trim', chamfer: 0.04 },
              { id: 'jetpack', kind: 'box', size: [0.4, 0.48, 0.2], at: [0, 0.86, -0.26], material: 'trim' },
              { id: 'head', kind: 'box', size: [0.44, 0.42, 0.4], at: [0, 1.38, 0], material: 'chassis', chamfer: 0.1 },
              { id: 'visor', kind: 'box', size: [0.36, 0.14, 0.12], at: [0, 1.4, 0.2], material: 'visor' },
              { id: 'antenna', kind: 'cylinder', size: [0.05, 0.24, 0.05], at: [0, 1.71, 0], material: 'visor' },
            ],
          }
        : {
            subject: biome === 'fantasy_forest' ? 'forest_ranger' : 'island_explorer',
            units: 'metres',
            forward: '+z',
            height_metres: 1.8,
            materials: {
              tunic: { baseColor: primaryCol, metallic: 0.1, roughness: 0.65 },
              cloak: { baseColor: biome === 'fantasy_forest' ? [0.12, 0.46, 0.28, 1] : [0.92, 0.45, 0.16, 1], metallic: 0.05, roughness: 0.8 },
              crest: { baseColor: accentCol, metallic: 0.4, roughness: 0.3 },
              leather: { baseColor: [0.36, 0.22, 0.12, 1], metallic: 0.05, roughness: 0.75 },
            },
            parts: [
              { id: 'legs', kind: 'cylinder', size: [0.34, 0.55, 0.28], at: [0, 0.275, 0], material: 'leather' },
              { id: 'torso', kind: 'box', size: [0.52, 0.68, 0.34], at: [0, 0.89, 0], material: 'tunic', chamfer: 0.08 },
              { id: 'arm_l', kind: 'box', size: [0.16, 0.52, 0.18], at: [-0.38, 0.88, 0], material: 'tunic', chamfer: 0.04 },
              { id: 'arm_r', kind: 'box', size: [0.16, 0.52, 0.18], at: [0.38, 0.88, 0], material: 'tunic', chamfer: 0.04 },
              { id: 'pauldron_l', kind: 'sphere', size: [0.22, 0.18, 0.22], at: [-0.36, 1.15, 0], material: 'crest' },
              { id: 'pauldron_r', kind: 'sphere', size: [0.22, 0.18, 0.22], at: [0.36, 1.15, 0], material: 'crest' },
              { id: 'cape', kind: 'box', size: [0.48, 0.66, 0.1], at: [0, 0.84, -0.21], material: 'cloak' },
              { id: 'head', kind: 'sphere', size: [0.42, 0.42, 0.42], at: [0, 1.44, 0], material: 'tunic' },
              { id: 'crest', kind: 'cone', size: [0.32, 0.32, 0.34], at: [0, 1.72, 0.04], material: 'crest' },
            ],
          };

    const collectibleSpec: Record<string, unknown> = {
      subject: biome === 'futuristic_cyber' ? 'energy_core' : 'mana_crystal',
      units: 'metres',
      forward: '+z',
      height_metres: 0.9,
      materials: {
        gem: { baseColor: accentCol, metallic: 0.25, roughness: 0.15 },
        ring: { baseColor: [0.9, 0.95, 1.0, 1], metallic: 0.85, roughness: 0.2 },
      },
      parts: [
        { id: 'bottom_spire', kind: 'cone', size: [0.46, 0.42, 0.46], at: [0, 0.21, 0], rotation: [180, 0, 0], material: 'gem' },
        { id: 'top_spire', kind: 'cone', size: [0.46, 0.48, 0.46], at: [0, 0.66, 0], material: 'gem' },
        { id: 'collar', kind: 'torus', size: [0.58, 0.12, 0.58], at: [0, 0.42, 0], rotation: [90, 0, 0], material: 'ring' },
      ],
    };

    const enemySpec: Record<string, unknown> = isSpace
      ? {
          subject: 'void_interceptor_drone',
          units: 'metres',
          forward: '+z',
          height_metres: 0.55,
          materials: {
            hull: { baseColor: [0.85, 0.16, 0.24, 1], metallic: 0.65, roughness: 0.3 },
            wing: { baseColor: [0.18, 0.16, 0.26, 1], metallic: 0.75, roughness: 0.35 },
            core: { baseColor: [1.0, 0.8, 0.2, 1], metallic: 0.2, roughness: 0.15 },
          },
          parts: [
            { id: 'hull', kind: 'box', size: [0.65, 0.36, 1.5], at: [0, 0.5, 0], material: 'hull', chamfer: 0.08 },
            { id: 'wing_l', kind: 'box', size: [0.95, 0.1, 0.55], at: [-0.72, 0.5, -0.1], material: 'wing' },
            { id: 'wing_r', kind: 'box', size: [0.95, 0.1, 0.55], at: [0.72, 0.5, -0.1], material: 'wing' },
            { id: 'core', kind: 'sphere', size: [0.42, 0.42, 0.42], at: [0, 0.66, 0.25], material: 'core' },
          ],
        }
      : isRacing3d
        ? {
            subject: 'rival_gt_racer',
            units: 'metres',
            forward: '+z',
            height_metres: 0.86,
            materials: {
              chassis: { baseColor: [0.88, 0.18, 0.22, 1], metallic: 0.7, roughness: 0.25 },
              spoiler: { baseColor: [0.98, 0.8, 0.15, 1], metallic: 0.4, roughness: 0.3 },
              tire: { baseColor: [0.1, 0.12, 0.15, 1], metallic: 0.1, roughness: 0.85 },
            },
            parts: [
              { id: 'body', kind: 'box', size: [1.15, 0.42, 2.2], at: [0, 0.36, 0], material: 'chassis', chamfer: 0.08 },
              { id: 'cabin', kind: 'box', size: [0.78, 0.34, 0.9], at: [0, 0.7, -0.05], material: 'spoiler', chamfer: 0.06 },
              { id: 'wing', kind: 'box', size: [1.22, 0.12, 0.34], at: [0, 0.84, -0.95], material: 'spoiler' },
              { id: 'wheel_fl', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [-0.62, 0.22, 0.68], rotation: [0, 0, 90], material: 'tire' },
              { id: 'wheel_fr', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [0.62, 0.22, 0.68], rotation: [0, 0, 90], material: 'tire' },
              { id: 'wheel_rl', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [-0.62, 0.22, -0.68], rotation: [0, 0, 90], material: 'tire' },
              { id: 'wheel_rr', kind: 'cylinder', size: [0.36, 0.24, 0.36], at: [0.62, 0.22, -0.68], rotation: [0, 0, 90], material: 'tire' },
            ],
          }
        : {
            subject: biome === 'futuristic_cyber' ? 'security_drone' : 'shadow_golem',
            units: 'metres',
            forward: '+z',
            height_metres: 1.5,
            materials: {
              body: { baseColor: [0.85, 0.18, 0.22, 1], metallic: 0.4, roughness: 0.45 },
              core: { baseColor: [0.16, 0.14, 0.22, 1], metallic: 0.6, roughness: 0.35 },
              eyes: { baseColor: [1.0, 0.85, 0.2, 1], metallic: 0.1, roughness: 0.2 },
            },
            parts: [
              { id: 'base', kind: 'cylinder', size: [0.64, 0.5, 0.64], at: [0, 0.25, 0], material: 'core' },
              { id: 'chest', kind: 'box', size: [0.88, 0.68, 0.64], at: [0, 0.84, 0], material: 'body', chamfer: 0.1 },
              { id: 'shoulder_l', kind: 'box', size: [0.24, 0.46, 0.3], at: [-0.56, 0.88, 0], material: 'core', chamfer: 0.06 },
              { id: 'shoulder_r', kind: 'box', size: [0.24, 0.46, 0.3], at: [0.56, 0.88, 0], material: 'core', chamfer: 0.06 },
              { id: 'eye_visor', kind: 'box', size: [0.44, 0.12, 0.12], at: [0, 0.96, 0.34], material: 'eyes' },
              { id: 'horn_crown', kind: 'cone', size: [0.55, 0.36, 0.55], at: [0, 1.36, 0], material: 'body' },
            ],
          };

    const propSpec: Record<string, unknown> =
      isSpace
        ? {
            subject: 'space_relay_beacon',
            units: 'metres',
            forward: '+z',
            height_metres: 2.2,
            materials: {
              metal: { baseColor: [0.24, 0.28, 0.36, 1], metallic: 0.8, roughness: 0.28 },
              beacon: { baseColor: accentCol, metallic: 0.15, roughness: 0.2 },
            },
            parts: [
              { id: 'base', kind: 'cylinder', size: [0.7, 0.4, 0.7], at: [0, 0.2, 0], material: 'metal' },
              { id: 'mast', kind: 'cylinder', size: [0.22, 1.4, 0.22], at: [0, 1.1, 0], material: 'metal' },
              { id: 'dish', kind: 'cone', size: [0.9, 0.4, 0.9], at: [0, 1.95, 0], material: 'beacon' },
            ],
          }
        : isRacing3d || biome === 'futuristic_cyber'
        ? {
            subject: 'neon_pylon',
            units: 'metres',
            forward: '+z',
            height_metres: 2.6,
            materials: {
              metal: { baseColor: [0.2, 0.24, 0.32, 1], metallic: 0.8, roughness: 0.3 },
              beacon: { baseColor: primaryCol, metallic: 0.1, roughness: 0.2 },
            },
            parts: [
              { id: 'plinth', kind: 'box', size: [0.9, 0.4, 0.9], at: [0, 0.2, 0], material: 'metal' },
              { id: 'column', kind: 'cylinder', size: [0.42, 1.8, 0.42], at: [0, 1.3, 0], material: 'metal' },
              { id: 'beacon', kind: 'sphere', size: [0.52, 0.46, 0.52], at: [0, 2.38, 0], material: 'beacon' },
            ],
          }
        : {
            subject: biome === 'fantasy_forest' ? 'pine_tree' : 'tropical_totem',
            units: 'metres',
            forward: '+z',
            height_metres: 2.8,
            materials: {
              bark: { baseColor: [0.44, 0.27, 0.14, 1], metallic: 0.0, roughness: 0.85 },
              foliage: { baseColor: [0.14, 0.58, 0.26, 1], metallic: 0.0, roughness: 0.7 },
              rock: { baseColor: [0.42, 0.45, 0.48, 1], metallic: 0.05, roughness: 0.9 },
            },
            parts: [
              { id: 'base_rock', kind: 'cylinder', size: [0.8, 0.25, 0.75], at: [0, 0.125, 0], material: 'rock' },
              { id: 'trunk', kind: 'cylinder', size: [0.4, 1.15, 0.4], at: [0, 0.65, 0], material: 'bark' },
              { id: 'canopy_low', kind: 'cone', size: [1.65, 1.05, 1.65], at: [0, 1.45, 0], material: 'foliage' },
              { id: 'canopy_mid', kind: 'cone', size: [1.3, 0.95, 1.3], at: [0, 2.05, 0], material: 'foliage' },
              { id: 'canopy_top', kind: 'cone', size: [0.9, 0.85, 0.9], at: [0, 2.55, 0], material: 'foliage' },
            ],
          };

    return {
      biome,
      tasks: [
        { id: 'hero-3d', role: 'hero', subject: String(heroSpec.subject), spec: heroSpec },
        { id: 'collectible-3d', role: 'collectible', subject: String(collectibleSpec.subject), spec: collectibleSpec },
        { id: 'enemy-3d', role: 'enemy', subject: String(enemySpec.subject), spec: enemySpec },
        { id: 'env-prop-3d', role: 'environment_prop', subject: String(propSpec.subject), spec: propSpec },
      ],
    };
  }
}

