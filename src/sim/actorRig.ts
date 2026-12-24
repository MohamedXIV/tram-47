import { z } from 'zod';
import type { ActorEntity } from './cast';
import type { ResolvedPlayerVisuals } from './rules';
import type { ExpressionId } from './types';

/**
 * Phase 8 (T-32) — Unified Character API & Visual Contract (`ActorRigSpec`)
 *
 * Shared single source of truth for BOTH the Player and every NPC.
 * Enforces:
 *   1. Strict architectural world scale (1.55m–1.85m, comfortably under 2.05m doorways).
 *   2. Golden-Age 1947 Cairo Cinema Beautification (~6-head proportions; zero bobblehead/caricature).
 *   3. Decoupled renderer facades (`CharacterRendererFacade` for in-world 2.5D/OpenBone,
 *      `PortraitRendererFacade` for Rev2D `*.r2d.json` living dialogue portraits).
 */

export const ACTOR_WORLD_SCALE_BOUNDS = {
  minHeightMeters: 1.55,
  maxHeightMeters: 1.85,
  defaultMaleHeightMeters: 1.74,
  defaultFemaleHeightMeters: 1.66,
  doorwayClearanceMeters: 2.05,
  groundFloorHeightMeters: 3.6,
} as const;

export const SpringAnchorSchema = z.object({
  id: z.string().min(1),
  part: z.enum([
    'tarboosh_tassel',
    'hair',
    'scarf',
    'coat_hem',
    'head_follow',
  ]),
  stiffness: z.number().positive().default(18),
  damping: z.number().positive().default(4.5),
});

export type SpringAnchorSpec = z.infer<typeof SpringAnchorSchema>;

export const ActorRigSlotsSchema = z.object({
  headId: z.string().min(1),
  hairId: z.string().min(1),
  facialHairId: z.string().nullable().default(null),
  hatId: z.string().nullable().default(null),
  outfitTopId: z.string().nullable().default(null),
  outfitBottomId: z.string().nullable().default(null),
  fullOutfitId: z.string().min(1),
  eyewearId: z.string().nullable().default(null),
  handPropId: z.string().nullable().default(null),
});

export type ActorRigSlots = z.infer<typeof ActorRigSlotsSchema>;

export const ActorRigTintsSchema = z.object({
  primaryHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  skinToneHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type ActorRigTints = z.infer<typeof ActorRigTintsSchema>;

export const PortraitRigBindingSchema = z.object({
  backend: z.enum(['rev2d', 'layered_2d']).default('rev2d'),
  assetRef: z.string().min(1),
  rev2dRigPath: z.string().min(1).optional(),
  supportsBlink: z.boolean().default(true),
  supportsLipSync: z.boolean().default(true),
});

export type PortraitRigBinding = z.infer<typeof PortraitRigBindingSchema>;

export const ActorRigSpecSchema = z.object({
  actorId: z.string().min(1),
  subjectKind: z.enum(['player', 'npc']),
  visualDirection: z
    .literal('cairo_1947_beautified')
    .default('cairo_1947_beautified'),
  worldHeightMeters: z
    .number()
    .min(ACTOR_WORLD_SCALE_BOUNDS.minHeightMeters)
    .max(ACTOR_WORLD_SCALE_BOUNDS.maxHeightMeters),
  headProportionRatio: z.number().min(5.5).max(6.8).default(6.0),
  inWorldBackend: z
    .enum(['modular_spritesheet', 'open_bone'])
    .default('modular_spritesheet'),
  slots: ActorRigSlotsSchema,
  tints: ActorRigTintsSchema,
  springAnchors: z.array(SpringAnchorSchema).default([]),
  portraitRig: PortraitRigBindingSchema,
});

export type ActorRigSpec = z.infer<typeof ActorRigSpecSchema>;

/**
 * Decoupled in-world 2.5D character rendering boundary (Babylon.js plane/OpenBone).
 */
export interface CharacterRendererFacade {
  readonly backendId: 'modular_spritesheet' | 'open_bone';
  applyRig(spec: ActorRigSpec): void;
  setPoseState(state: 'idle' | 'walk' | 'talk', facing: 1 | -1): void;
  stepSecondaryMotion(deltaSeconds: number, velocityX: number): void;
  dispose(): void;
}

/**
 * Decoupled close-up dialogue portrait rendering boundary (Rev2D `*.r2d.json` or layered 2D).
 */
export interface PortraitRendererFacade {
  readonly backendId: 'rev2d' | 'layered_2d';
  loadPortrait(spec: ActorRigSpec): void;
  setExpression(expression: ExpressionId): void;
  setSpeaking(isSpeaking: boolean): void;
  dispose(): void;
}

export function clampActorWorldHeight(heightMeters: number): number {
  if (!Number.isFinite(heightMeters)) {
    return ACTOR_WORLD_SCALE_BOUNDS.defaultMaleHeightMeters;
  }
  return Math.min(
    ACTOR_WORLD_SCALE_BOUNDS.maxHeightMeters,
    Math.max(ACTOR_WORLD_SCALE_BOUNDS.minHeightMeters, heightMeters)
  );
}

function defaultTintsFromPaletteHint(paletteHint: string): ActorRigTints {
  const hint = paletteHint.toLowerCase();
  if (hint.includes('navy') || hint.includes('slate')) {
    return {
      primaryHex: '#243042',
      secondaryHex: '#e8dfc8',
      accentHex: '#9e262b',
      skinToneHex: '#d8a986',
    };
  }
  if (hint.includes('emerald') || hint.includes('olive') || hint.includes('sage')) {
    return {
      primaryHex: '#3f5f52',
      secondaryHex: '#efe6d5',
      accentHex: '#c69a4b',
      skinToneHex: '#dcb190',
    };
  }
  if (hint.includes('burgundy') || hint.includes('rose')) {
    return {
      primaryHex: '#7d303c',
      secondaryHex: '#f1e7d8',
      accentHex: '#d4b47c',
      skinToneHex: '#dcb190',
    };
  }
  return {
    primaryHex: '#b48c60',
    secondaryHex: '#f3ead8',
    accentHex: '#9a2429',
    skinToneHex: '#d9ab88',
  };
}

function buildDefaultSprings(hatId: string | null, isLongHair: boolean): SpringAnchorSpec[] {
  const anchors: SpringAnchorSpec[] = [
    {
      id: 'head_follow_main',
      part: 'head_follow',
      stiffness: 22,
      damping: 5.5,
    },
  ];
  if (hatId && hatId.includes('tarboosh')) {
    anchors.push({
      id: 'tarboosh_tassel_swing',
      part: 'tarboosh_tassel',
      stiffness: 14,
      damping: 3.4,
    });
  }
  if (isLongHair) {
    anchors.push({
      id: 'hair_wave_follow',
      part: 'hair',
      stiffness: 16,
      damping: 4.0,
    });
  }
  return anchors;
}

/**
 * Converts any data-driven NPC `ActorEntity` into the unified `ActorRigSpec`.
 */
export function buildActorRigFromNpc(
  actor: ActorEntity,
  overrides?: Partial<Pick<ActorRigSpec, 'worldHeightMeters' | 'inWorldBackend'>>
): ActorRigSpec {
  const isFemale =
    actor.appearance.archetype === 'lady_modern' ||
    actor.appearance.archetype === 'lady_traditional';
  const hatId =
    actor.appearance.hatVariant === 'none'
      ? null
      : actor.appearance.hatVariant === 'tarboush'
        ? 'tarboosh_classic'
        : actor.appearance.hatVariant;

  return ActorRigSpecSchema.parse({
    actorId: actor.id,
    subjectKind: 'npc',
    visualDirection: 'cairo_1947_beautified',
    worldHeightMeters: clampActorWorldHeight(
      overrides?.worldHeightMeters ??
        (isFemale
          ? ACTOR_WORLD_SCALE_BOUNDS.defaultFemaleHeightMeters
          : ACTOR_WORLD_SCALE_BOUNDS.defaultMaleHeightMeters)
    ),
    headProportionRatio: 6.0,
    inWorldBackend: overrides?.inWorldBackend ?? 'modular_spritesheet',
    slots: {
      headId: actor.appearance.headVariant,
      hairId: isFemale ? 'waves_1947_classic' : 'parted_1947_neat',
      facialHairId: isFemale ? null : 'mustache_cairo_thin',
      hatId,
      outfitTopId: null,
      outfitBottomId: null,
      fullOutfitId: actor.appearance.bodyVariant,
      eyewearId: null,
      handPropId: null,
    },
    tints: defaultTintsFromPaletteHint(actor.appearance.paletteHint),
    springAnchors: buildDefaultSprings(hatId, isFemale),
    portraitRig: {
      backend: 'rev2d',
      assetRef: `portraits/${actor.id}_bust.png`,
      rev2dRigPath: `portraits/${actor.id}.r2d.json`,
      supportsBlink: true,
      supportsLipSync: true,
    },
  });
}

/**
 * Converts the Player's live `ResolvedPlayerVisuals` into the exact same unified `ActorRigSpec`
 * used by NPCs, ensuring wardrobe, barber, and Creation Studio parity.
 */
export function buildActorRigFromPlayer(
  visuals: ResolvedPlayerVisuals,
  overrides?: Partial<Pick<ActorRigSpec, 'worldHeightMeters' | 'inWorldBackend'>>
): ActorRigSpec {
  const hatId = visuals.equippedBySlot.hat ?? visuals.hatStyle ?? null;
  const hairId =
    visuals.equippedBySlot.head ??
    (visuals.headStyle === 'film_star'
      ? 'parted_1947_film_star'
      : 'parted_1947_neat');
  const facialHairId =
    visuals.headStyle === 'film_star'
      ? 'mustache_cairo_thin'
      : 'mustache_classic';

  return ActorRigSpecSchema.parse({
    actorId: 'player',
    subjectKind: 'player',
    visualDirection: 'cairo_1947_beautified',
    worldHeightMeters: clampActorWorldHeight(
      overrides?.worldHeightMeters ??
        ACTOR_WORLD_SCALE_BOUNDS.defaultMaleHeightMeters
    ),
    headProportionRatio: 6.0,
    inWorldBackend: overrides?.inWorldBackend ?? 'modular_spritesheet',
    slots: {
      headId: visuals.headStyle || 'classic',
      hairId,
      facialHairId,
      hatId,
      outfitTopId: null,
      outfitBottomId: null,
      fullOutfitId: visuals.equippedBySlot.body ?? visuals.bodyStyle ?? 'effendi_suit',
      eyewearId: visuals.hasMonocle ? 'brass_monocle' : null,
      handPropId: visuals.hasSilverCane ? 'silver_cane' : null,
    },
    tints:
      visuals.bodyStyle === 'soliman_tailored'
        ? defaultTintsFromPaletteHint('navy')
        : defaultTintsFromPaletteHint('camel'),
    springAnchors: buildDefaultSprings(hatId, false),
    portraitRig: {
      backend: 'rev2d',
      assetRef: 'portraits/player_bust.png',
      rev2dRigPath: 'portraits/player.r2d.json',
      supportsBlink: true,
      supportsLipSync: true,
    },
  });
}

/**
 * Immutable slot swap helper for tailors, barbers, and Creation Studio live preview.
 */
export function applySlotChangeToActorRig(
  rig: ActorRigSpec,
  slot: keyof ActorRigSlots,
  value: string | null,
  primaryTintHex?: string
): ActorRigSpec {
  const nextSlots: ActorRigSlots = {
    ...rig.slots,
    [slot]: value,
  } as ActorRigSlots;
  const nextTints: ActorRigTints = primaryTintHex
    ? { ...rig.tints, primaryHex: primaryTintHex }
    : rig.tints;

  return ActorRigSpecSchema.parse({
    ...rig,
    slots: nextSlots,
    tints: nextTints,
    springAnchors: buildDefaultSprings(
      nextSlots.hatId,
      nextSlots.hairId.includes('wave') || nextSlots.hairId.includes('long')
    ),
  });
}
