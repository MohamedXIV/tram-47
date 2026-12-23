import { z } from 'zod';
import cairoCastRaw from '../../content/npcs/cairo_cast.json';
import worldLocationsRaw from '../../content/world/locations.json';
import {
  BilingualTextSchema,
  DialoguePoolSchema,
  type DialoguePool,
} from '../narrative/schema';
import type {
  BilingualText,
  InteractableDefinition,
  LocationDefinition,
  NpcId,
  Point2D,
  TimeSlot,
} from './types';

// Auto-discover all NPC dialogue pools under content/dialogue/pools/*.json
const rawDialoguePoolModules = import.meta.glob<unknown>(
  '../../content/dialogue/pools/*.json',
  { eager: true, import: 'default' }
);

const Point2DSchema = z.object({
  x: z.number(),
  z: z.number(),
});

const ScheduleEntrySchema = z.object({
  location: z.string().min(1),
  position: Point2DSchema,
  interactionRadius: z.number().positive(),
  activity: z.string().min(1),
});

const ModularAppearanceSchema = z.object({
  archetype: z.enum([
    'effendi',
    'baladi',
    'lady_modern',
    'lady_traditional',
    'worker',
  ]),
  headVariant: z.string().min(1),
  bodyVariant: z.string().min(1),
  hatVariant: z.enum(['tarboush', 'galabeya_cap', 'headscarf', 'none']),
  paletteHint: z.string().min(1),
});

const ActorIdentitySchema = z.object({
  observableDescriptor: BilingualTextSchema,
  knownFullLabel: BilingualTextSchema,
  roleLabel: BilingualTextSchema,
});

const ActorKnowledgeProfileSchema = z.object({
  homeDistrict: z.string().min(1),
  workDistrict: z.string().min(1),
  familiarDistricts: z.array(z.string().min(1)),
  knownTransitPlaces: z.array(z.string().min(1)),
  knownLocalPlaces: z.array(z.string().min(1)),
});

const ActorComponentsSchema = z.object({
  lifeMatrix: z
    .object({
      enabled: z.boolean(),
      autonomyWeight: z.number(),
    })
    .optional(),
  districtAnchor: z
    .object({
      location: z.string().min(1),
      role: z.enum([
        'bawwab',
        'ahwagy',
        'conductor',
        'broker',
        'neighbor_elder',
      ]),
    })
    .optional(),
});

export const NamedActorRecordSchema = z.object({
  id: z.string().min(1),
  tier: z.enum(['core', 'secondary', 'background']),
  formalName: BilingualTextSchema.optional(),
  introSelfFlags: z.array(z.string().min(1)).optional().default([]),
  appearance: ModularAppearanceSchema,
  identity: ActorIdentitySchema,
  knowledgeProfile: ActorKnowledgeProfileSchema,
  components: ActorComponentsSchema.optional().default({}),
  schedule: z
    .object({
      morning: ScheduleEntrySchema.optional(),
      commute: ScheduleEntrySchema.optional(),
      work: ScheduleEntrySchema.optional(),
      evening: ScheduleEntrySchema.optional(),
      night: ScheduleEntrySchema.optional(),
    })
    .optional(),
});

export const BackgroundTemplateSchema = z.object({
  key: z.string().min(1),
  appearance: ModularAppearanceSchema,
  observableDescriptor: BilingualTextSchema,
  knownFullLabel: BilingualTextSchema,
  roleLabel: BilingualTextSchema,
  homeDistrict: z.string().min(1),
  workDistrict: z.string().min(1),
  knownTransitPlaces: z.array(z.string().min(1)),
  knownLocalPlaces: z.array(z.string().min(1)),
});

export const CastCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  namedActors: z.array(NamedActorRecordSchema),
  backgroundTemplates: z.array(BackgroundTemplateSchema),
});

const InteractableActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('portal'),
    targetLocation: z.string().min(1),
    requiresPropertyAccess: z.string().min(1).optional(),
    lockedNotice: BilingualTextSchema.optional(),
  }),
  z.object({
    type: z.literal('talk_npc'),
    npcId: z.string().min(1),
  }),
  z.object({
    type: z.literal('open_modal'),
    modal: z.enum(['newspaper', 'shop', 'shopfront', 'barber_salon']),
  }),
  z.object({
    type: z.literal('transit_work'),
  }),
  z.object({
    type: z.literal('sleep_rest'),
  }),
]);

export const LocationDefinitionSchema = z.object({
  id: z.string().min(1),
  name: BilingualTextSchema,
  isExterior: z.boolean(),
  canFurnish: z.boolean().optional().default(false),
  onVisitFlag: z.string().min(1).optional(),
  spawnPosition: Point2DSchema,
  returnPositions: z.record(z.string(), Point2DSchema).optional().default({}),
  lockedNotice: BilingualTextSchema.optional(),
});

export const InteractableDefinitionSchema = z.object({
  id: z.string().min(1),
  location: z.string().min(1),
  kind: z.enum(['door', 'npc', 'transit', 'shop', 'object', 'bed']),
  position: Point2DSchema,
  interactionRadius: z.number().positive(),
  supportedChannels: z.array(z.enum(['in_person', 'phone'])),
  action: InteractableActionSchema.optional(),
  iconKey: z.string().min(1).optional(),
  label: BilingualTextSchema.optional(),
  dynamicPositionFurnitureId: z.string().min(1).optional(),
});

export const WorldLocationsCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  locations: z.array(LocationDefinitionSchema),
  interactables: z.array(InteractableDefinitionSchema),
});

export type NamedActorRecord = z.infer<typeof NamedActorRecordSchema>;
export type BackgroundTemplateRecord = z.infer<typeof BackgroundTemplateSchema>;
export type CastCatalog = z.infer<typeof CastCatalogSchema>;
export type WorldLocationsCatalog = z.infer<typeof WorldLocationsCatalogSchema>;

export interface ContentModPatch {
  modId: string;
  namedActors?: NamedActorRecord[];
  backgroundTemplates?: BackgroundTemplateRecord[];
  locations?: LocationDefinition[];
  interactables?: InteractableDefinition[];
  dialoguePools?: Record<NpcId, DialoguePool>;
}

export interface ContentRegistry {
  namedActorsById: Record<string, NamedActorRecord>;
  scheduledNpcIds: string[];
  backgroundTemplates: BackgroundTemplateRecord[];
  locationsById: Record<string, LocationDefinition>;
  exteriorLocationIds: Set<string>;
  staticInteractables: InteractableDefinition[];
  staticInteractablesById: Record<string, InteractableDefinition>;
  dialoguePoolsByNpcId: Record<string, DialoguePool>;
  appliedModIds: string[];
}

function buildBaseDialoguePools(): Record<string, DialoguePool> {
  const pools: Record<string, DialoguePool> = {};
  for (const [path, raw] of Object.entries(rawDialoguePoolModules)) {
    const parsed = DialoguePoolSchema.parse(raw);
    const npcId = path.split('/').pop()?.replace(/\.json$/i, '') ?? '';
    if (npcId) {
      pools[npcId] = parsed;
    }
  }
  return pools;
}

function mergeById<T extends { id: string }>(
  base: readonly T[],
  additions?: readonly T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(item.id, item);
  if (additions) {
    for (const item of additions) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function mergeByKey<T extends { key: string }>(
  base: readonly T[],
  additions?: readonly T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(item.key, item);
  if (additions) {
    for (const item of additions) map.set(item.key, item);
  }
  return Array.from(map.values());
}

export function buildContentRegistry(
  patches: readonly ContentModPatch[] = []
): ContentRegistry {
  const baseCast = CastCatalogSchema.parse(cairoCastRaw);
  const baseWorld = WorldLocationsCatalogSchema.parse(worldLocationsRaw);
  let namedActors = [...baseCast.namedActors];
  let backgroundTemplates = [...baseCast.backgroundTemplates];
  let locations: LocationDefinition[] = [...baseWorld.locations];
  let interactables: InteractableDefinition[] = [...baseWorld.interactables];
  const dialoguePoolsByNpcId: Record<string, DialoguePool> =
    buildBaseDialoguePools();
  const appliedModIds: string[] = [];

  for (const patch of patches) {
    appliedModIds.push(patch.modId);
    if (patch.namedActors?.length) {
      const parsed = patch.namedActors.map((a) =>
        NamedActorRecordSchema.parse(a)
      );
      namedActors = mergeById(namedActors, parsed);
    }
    if (patch.backgroundTemplates?.length) {
      const parsed = patch.backgroundTemplates.map((t) =>
        BackgroundTemplateSchema.parse(t)
      );
      backgroundTemplates = mergeByKey(backgroundTemplates, parsed);
    }
    if (patch.locations?.length) {
      const parsed = patch.locations.map((l) =>
        LocationDefinitionSchema.parse(l)
      );
      locations = mergeById(locations, parsed);
    }
    if (patch.interactables?.length) {
      const parsed = patch.interactables.map((i) =>
        InteractableDefinitionSchema.parse(i)
      );
      interactables = mergeById(interactables, parsed);
    }
    if (patch.dialoguePools) {
      for (const [npcId, pool] of Object.entries(patch.dialoguePools)) {
        dialoguePoolsByNpcId[npcId] = DialoguePoolSchema.parse(pool);
      }
    }
  }

  const namedActorsById: Record<string, NamedActorRecord> = {};
  const scheduledNpcIds: string[] = [];
  for (const actor of namedActors) {
    namedActorsById[actor.id] = actor;
    if (actor.schedule && Object.keys(actor.schedule).length > 0) {
      scheduledNpcIds.push(actor.id);
    }
  }

  const locationsById: Record<string, LocationDefinition> = {};
  const exteriorLocationIds = new Set<string>();
  for (const loc of locations) {
    locationsById[loc.id] = loc;
    if (loc.isExterior) exteriorLocationIds.add(loc.id);
  }

  const staticInteractablesById: Record<string, InteractableDefinition> = {};
  for (const item of interactables) {
    staticInteractablesById[item.id] = item;
  }

  return {
    namedActorsById,
    scheduledNpcIds,
    backgroundTemplates,
    locationsById,
    exteriorLocationIds,
    staticInteractables: interactables,
    staticInteractablesById,
    dialoguePoolsByNpcId,
    appliedModIds,
  };
}

let activeContentRegistry: ContentRegistry = buildContentRegistry();

export function getActiveContentRegistry(): ContentRegistry {
  return activeContentRegistry;
}

export function applyContentModPatches(
  patches: readonly ContentModPatch[]
): ContentRegistry {
  activeContentRegistry = buildContentRegistry(patches);
  return activeContentRegistry;
}

export function resetContentRegistry(): ContentRegistry {
  activeContentRegistry = buildContentRegistry();
  return activeContentRegistry;
}

export function getLocationDef(locationId: string): LocationDefinition | undefined {
  return activeContentRegistry.locationsById[locationId];
}

export function resolveLocationSpawnPosition(
  targetLocation: string,
  fromLocation?: string
): Point2D {
  const def = activeContentRegistry.locationsById[targetLocation];
  if (!def) return { x: 0, z: 0 };
  if (fromLocation && fromLocation !== targetLocation && def.returnPositions) {
    if (def.returnPositions[fromLocation]) {
      return { ...def.returnPositions[fromLocation] };
    }
    if (def.returnPositions['*']) {
      return { ...def.returnPositions['*'] };
    }
  }
  return { ...def.spawnPosition };
}

export function getNpcFormalName(npcId: string): BilingualText {
  const actor = activeContentRegistry.namedActorsById[npcId];
  if (actor?.formalName) return actor.formalName;
  if (actor?.identity.knownFullLabel) return actor.identity.knownFullLabel;
  return { ar: npcId, en: npcId };
}

export function getNpcIntroSelfFlags(npcId: string): readonly string[] {
  return activeContentRegistry.namedActorsById[npcId]?.introSelfFlags ?? [];
}

export function getNpcScheduleEntry(
  npcId: string,
  timeSlot: TimeSlot
):
  | {
      location: string;
      position: Point2D;
      interactionRadius: number;
      activity: string;
    }
  | undefined {
  return activeContentRegistry.namedActorsById[npcId]?.schedule?.[timeSlot];
}
