import { z } from 'zod';
import dialogueComposerRaw from '../../content/dialogue/composer.json';
import cairoCastRaw from '../../content/npcs/cairo_cast.json';
import lifeMatrixRaw from '../../content/sim/life_matrix.json';
import rumorsRaw from '../../content/sim/rumors.json';
import worldLocationsRaw from '../../content/world/locations.json';
import wayfindingRaw from '../../content/world/wayfinding.json';
import {
  ClosingClauseSchema,
  ComposerCatalogSchema,
  CoreClauseSchema,
  OpeningClauseSchema,
  ProactiveTemplateSchema,
  type ComposerCatalog,
} from '../narrative/dialogueComposer';
import {
  BilingualTextSchema,
  DialoguePoolSchema,
  type DialoguePool,
} from '../narrative/schema';
import {
  AmbientRumorDefSchema,
  EventRumorTemplateSchema,
  RumorCatalogSchema,
  type RumorCatalog,
} from './rumors';
import {
  DEFAULT_TRANSIT_NETWORK,
  TransitLineSchema,
  TransitStopSchema,
  type TransitNetworkCatalog,
} from './transitNetwork';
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

const TimeSlotSchema = z.enum([
  'morning',
  'commute',
  'work',
  'evening',
  'night',
]);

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

const WeeklyScheduleBlockSchema = z.object({
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(0).max(1440),
  days: z
    .array(
      z.enum([
        'all',
        'workday',
        'friday',
        'sun',
        'mon',
        'tue',
        'wed',
        'thu',
        'fri',
        'sat',
      ])
    )
    .min(1),
  location: z.string().min(1),
  position: Point2DSchema,
  patrolMinX: z.number().optional(),
  patrolMaxX: z.number().optional(),
  interactionRadius: z.number().positive(),
  activity: z.string().min(1),
  goalLabel: BilingualTextSchema,
  isOnDuty: z.boolean().optional().default(false),
  availability: z.enum(['free', 'busy', 'unavailable']).optional().default('free'),
});

const NpcServiceOfferingSchema = z.object({
  kind: z.enum([
    'barber',
    'tailor',
    'furnishings',
    'shopfront',
    'office_shift',
    'newspaper',
    'pension_lodging',
    'landlord_lease',
  ]),
  venueLocationId: z.string().min(1),
  modalTarget: z
    .enum([
      'newspaper',
      'shop',
      'shopfront',
      'barber_salon',
      'transit_map',
      'office',
    ])
    .optional(),
  jobId: z.string().min(1).optional(),
  propertyId: z.string().min(1).optional(),
  pricePiasters: z.number().int().min(0).optional(),
  label: BilingualTextSchema,
  openMinute: z.number().int().min(0).max(1439),
  closeMinute: z.number().int().min(1).max(1440),
  closedOnFriday: z.boolean().optional().default(false),
});

const ImpressionWeightsSchema = z.object({
  education: z.number().min(0).max(1),
  rankAndTitle: z.number().min(0).max(1),
  eloquenceAndTact: z.number().min(0).max(1),
  groomingAndAttire: z.number().min(0).max(1),
  wealthAndStanding: z.number().min(0).max(1),
  etiquetteAndHistory: z.number().min(0).max(1),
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
  interactPromptUnknown: BilingualTextSchema.optional(),
  interactPromptKnown: BilingualTextSchema.optional(),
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
        'merchant',
        'barber',
        'tailor',
        'clerk',
        'pension_keeper',
        'landlord',
      ]),
    })
    .optional(),
});

export const NamedActorRecordSchema = z.object({
  id: z.string().min(1),
  tier: z.enum(['core', 'secondary', 'background']),
  formalName: BilingualTextSchema.optional(),
  dialogueVoice: z.string().min(1).optional().default('default_cairo'),
  romanceEligible: z.boolean().optional().default(false),
  portraitRigId: z.string().min(1).optional(),
  homeLocationId: z.string().min(1).optional(),
  workplaceLocationId: z.string().min(1).optional(),
  impressionWeights: ImpressionWeightsSchema.optional(),
  serviceOfferings: z.array(NpcServiceOfferingSchema).optional().default([]),
  weeklySchedule: z.array(WeeklyScheduleBlockSchema).optional().default([]),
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

const ModalTargetEnum = z.enum([
  'newspaper',
  'shop',
  'shopfront',
  'barber_salon',
  'transit_map',
  'office',
]);

const InteractableActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('portal'),
    targetLocation: z.string().min(1),
    requiresPropertyAccess: z.string().min(1).optional(),
    requiresPensionStay: z.boolean().optional(),
    requiresNpcHomeInvite: z.string().min(1).optional(),
    lockedNotice: BilingualTextSchema.optional(),
  }),
  z.object({
    type: z.literal('venue_access'),
    interiorLocation: z.string().min(1).optional(),
    fallbackModal: ModalTargetEnum.optional(),
    venueId: z.string().min(1).optional(),
    requiresPropertyAccess: z.string().min(1).optional(),
    requiresPensionStay: z.boolean().optional(),
    requiresNpcHomeInvite: z.string().min(1).optional(),
    lockedNotice: BilingualTextSchema.optional(),
  }),
  z.object({
    type: z.literal('talk_npc'),
    npcId: z.string().min(1),
  }),
  z.object({
    type: z.literal('open_modal'),
    modal: ModalTargetEnum,
    venueId: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('open_transit_map'),
    stopId: z.string().min(1),
  }),
  z.object({
    type: z.literal('transit_work'),
  }),
  z.object({
    type: z.literal('sleep_rest'),
  }),
]);

export const VenueInteriorProfileSchema = z.object({
  kind: z.enum([
    'barber',
    'tailor',
    'furnishings',
    'shopfront',
    'ahwa',
    'office_archives',
    'office_accounts',
    'office_press',
    'pension_lobby',
    'pension_room',
    'npc_home',
  ]),
  hostName: BilingualTextSchema.optional(),
  hostVariant: z
    .enum(['bawab', 'abdo', 'player', 'amina', 'nadia', 'umm_ibrahim'])
    .optional(),
  staffNpcIds: z.array(z.string().min(1)).optional().default([]),
  jobId: z.string().min(1).optional(),
  wallTone: z.string().min(1).optional(),
  accentTone: z.string().min(1).optional(),
});

export const LocationDefinitionSchema = z.object({
  id: z.string().min(1),
  name: BilingualTextSchema,
  unownedName: BilingualTextSchema.optional(),
  ownedName: BilingualTextSchema.optional(),
  districtId: z.string().min(1).optional(),
  sceneArchetype: z
    .enum([
      'exterior_hara',
      'exterior_street',
      'exterior_villa',
      'exterior_downtown',
      'staircase_sectional',
      'residence_hara',
      'residence_apartment',
      'residence_villa',
      'venue_interior',
    ])
    .optional(),
  isExterior: z.boolean(),
  canFurnish: z.boolean().optional().default(false),
  interiorLocationId: z.string().min(1).optional(),
  exitLocationId: z.string().min(1).optional(),
  onVisitFlag: z.string().min(1).optional(),
  spawnPosition: Point2DSchema,
  returnPositions: z.record(z.string(), Point2DSchema).optional().default({}),
  lockedNotice: BilingualTextSchema.optional(),
  venueProfile: VenueInteriorProfileSchema.optional(),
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
  ownedLabel: BilingualTextSchema.optional(),
  unownedLabel: BilingualTextSchema.optional(),
  dynamicPositionFurnitureId: z.string().min(1).optional(),
});

export const WorldLocationsCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  locations: z.array(LocationDefinitionSchema),
  interactables: z.array(InteractableDefinitionSchema),
});

export const WayfindingPlaceSchema = z.object({
  id: z.string().min(1),
  districtId: z.string().min(1),
  name: BilingualTextSchema,
  streetClue: BilingualTextSchema,
  transitDirections: BilingualTextSchema,
  localDirections: BilingualTextSchema,
});

export const WayfindingRepliesSchema = z.object({
  alreadyVisited: BilingualTextSchema,
  npcDoesNotKnowTransit: BilingualTextSchema,
  npcKnowsTransitOnly: BilingualTextSchema,
  actorDoesNotKnowTransit: BilingualTextSchema,
  actorKnowsTransitOnly: BilingualTextSchema,
});

export const WayfindingCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  jobOfficePlaces: z.record(z.string(), z.string().min(1)),
  replies: WayfindingRepliesSchema,
  places: z.array(WayfindingPlaceSchema),
});

export const LifeMatrixGoalTemplateSchema = z.object({
  mood: z.enum(['focused', 'warm', 'preoccupied', 'tired']),
  goal: BilingualTextSchema,
  busySlot: TimeSlotSchema,
  busyActivity: BilingualTextSchema,
});

export const OffscreenBeatDefSchema = z.object({
  slot: TimeSlotSchema,
  location: z.string().min(1),
  actors: z.tuple([z.string().min(1), z.string().min(1)]),
  summary: BilingualTextSchema,
  proposition: z.string().min(1),
  propositionValue: z.string().min(1),
  relationshipDelta: z.object({
    familiarity: z.number().optional(),
    affection: z.number().optional(),
    trust: z.number().optional(),
    respect: z.number().optional(),
  }),
});

export const LifeMatrixCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  defaultGoalRotation: z.array(LifeMatrixGoalTemplateSchema).min(1),
  goalRotations: z.record(z.string(), z.array(LifeMatrixGoalTemplateSchema).min(1)),
  offscreenBeats: z.array(OffscreenBeatDefSchema),
});

export type NamedActorRecord = z.infer<typeof NamedActorRecordSchema>;
export type BackgroundTemplateRecord = z.infer<typeof BackgroundTemplateSchema>;
export type CastCatalog = z.infer<typeof CastCatalogSchema>;
export type WorldLocationsCatalog = z.infer<typeof WorldLocationsCatalogSchema>;
export type WayfindingPlaceRecord = z.infer<typeof WayfindingPlaceSchema>;
export type WayfindingRepliesRecord = z.infer<typeof WayfindingRepliesSchema>;
export type LifeMatrixGoalTemplate = z.infer<typeof LifeMatrixGoalTemplateSchema>;
export type OffscreenBeatDef = z.infer<typeof OffscreenBeatDefSchema>;

export type NamedActorRecordInput = z.input<typeof NamedActorRecordSchema>;

export interface ContentModPatch {
  modId: string;
  namedActors?: NamedActorRecordInput[];
  backgroundTemplates?: BackgroundTemplateRecord[];
  locations?: LocationDefinition[];
  interactables?: InteractableDefinition[];
  dialoguePools?: Record<NpcId, DialoguePool>;
  wayfindingPlaces?: WayfindingPlaceRecord[];
  jobOfficePlaces?: Record<string, string>;
  goalRotations?: Record<string, LifeMatrixGoalTemplate[]>;
  offscreenBeats?: OffscreenBeatDef[];
  transitPatch?: {
    stops?: z.input<typeof TransitStopSchema>[];
    lines?: z.input<typeof TransitLineSchema>[];
  };
  composerPatch?: {
    openings?: z.input<typeof OpeningClauseSchema>[];
    cores?: z.input<typeof CoreClauseSchema>[];
    closings?: z.input<typeof ClosingClauseSchema>[];
    proactiveTemplates?: z.input<typeof ProactiveTemplateSchema>[];
  };
  rumorPatch?: {
    ambientRumors?: z.input<typeof AmbientRumorDefSchema>[];
    eventTemplates?: Record<string, z.input<typeof EventRumorTemplateSchema>>;
  };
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
  wayfindingPlacesById: Record<string, WayfindingPlaceRecord>;
  jobOfficePlaces: Record<string, string>;
  wayfindingReplies: WayfindingRepliesRecord;
  defaultGoalRotation: LifeMatrixGoalTemplate[];
  goalRotationsByNpcId: Record<string, LifeMatrixGoalTemplate[]>;
  offscreenBeats: OffscreenBeatDef[];
  composerCatalog: ComposerCatalog;
  rumorCatalog: RumorCatalog;
  transitNetwork: TransitNetworkCatalog;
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
  const baseWayfinding = WayfindingCatalogSchema.parse(wayfindingRaw);
  const baseLifeMatrix = LifeMatrixCatalogSchema.parse(lifeMatrixRaw);
  const baseComposer = ComposerCatalogSchema.parse(dialogueComposerRaw);
  const baseRumors = RumorCatalogSchema.parse(rumorsRaw);

  let namedActors = [...baseCast.namedActors];
  let backgroundTemplates = [...baseCast.backgroundTemplates];
  let locations: LocationDefinition[] = [...baseWorld.locations];
  let interactables: InteractableDefinition[] = [...baseWorld.interactables];
  let wayfindingPlaces: WayfindingPlaceRecord[] = [...baseWayfinding.places];
  const jobOfficePlaces: Record<string, string> = {
    ...baseWayfinding.jobOfficePlaces,
  };
  const goalRotationsByNpcId: Record<string, LifeMatrixGoalTemplate[]> = {
    ...baseLifeMatrix.goalRotations,
  };
  let offscreenBeats: OffscreenBeatDef[] = [...baseLifeMatrix.offscreenBeats];
  let composerCatalog: ComposerCatalog = {
    schemaVersion: baseComposer.schemaVersion,
    lexicon: { ...baseComposer.lexicon },
    openings: [...baseComposer.openings],
    bridges: [...baseComposer.bridges],
    cores: [...baseComposer.cores],
    closings: [...baseComposer.closings],
    proactiveTemplates: [...baseComposer.proactiveTemplates],
    memoryFollowUpTemplates: [...baseComposer.memoryFollowUpTemplates],
  };
  let rumorCatalog: RumorCatalog = {
    schemaVersion: baseRumors.schemaVersion,
    ambientRumors: [...baseRumors.ambientRumors],
    eventTemplates: { ...baseRumors.eventTemplates },
  };
  let transitNetwork: TransitNetworkCatalog = {
    ...DEFAULT_TRANSIT_NETWORK,
    stops: DEFAULT_TRANSIT_NETWORK.stops.map((s) => ({ ...s })),
    lines: DEFAULT_TRANSIT_NETWORK.lines.map((l) => ({
      ...l,
      segments: l.segments.map((seg) => ({ ...seg })),
    })),
  };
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
    if (patch.wayfindingPlaces?.length) {
      const parsed = patch.wayfindingPlaces.map((p) =>
        WayfindingPlaceSchema.parse(p)
      );
      wayfindingPlaces = mergeById(wayfindingPlaces, parsed);
    }
    if (patch.jobOfficePlaces) {
      for (const [jobId, placeId] of Object.entries(patch.jobOfficePlaces)) {
        jobOfficePlaces[jobId] = placeId;
      }
    }
    if (patch.goalRotations) {
      for (const [npcId, goals] of Object.entries(patch.goalRotations)) {
        goalRotationsByNpcId[npcId] = z
          .array(LifeMatrixGoalTemplateSchema)
          .min(1)
          .parse(goals);
      }
    }
    if (patch.offscreenBeats?.length) {
      const parsed = patch.offscreenBeats.map((b) =>
        OffscreenBeatDefSchema.parse(b)
      );
      offscreenBeats = [...offscreenBeats, ...parsed];
    }
    if (patch.transitPatch) {
      if (patch.transitPatch.stops?.length) {
        const parsed = patch.transitPatch.stops.map((s) =>
          TransitStopSchema.parse(s)
        );
        transitNetwork = {
          ...transitNetwork,
          stops: mergeById(transitNetwork.stops, parsed),
        };
      }
      if (patch.transitPatch.lines?.length) {
        const parsed = patch.transitPatch.lines.map((l) =>
          TransitLineSchema.parse(l)
        );
        transitNetwork = {
          ...transitNetwork,
          lines: mergeById(transitNetwork.lines, parsed),
        };
      }
    }
    if (patch.composerPatch) {
      if (patch.composerPatch.openings?.length) {
        const parsed = patch.composerPatch.openings.map((o) =>
          OpeningClauseSchema.parse(o)
        );
        composerCatalog = {
          ...composerCatalog,
          openings: mergeById(composerCatalog.openings, parsed),
        };
      }
      if (patch.composerPatch.cores?.length) {
        const parsed = patch.composerPatch.cores.map((c) =>
          CoreClauseSchema.parse(c)
        );
        composerCatalog = {
          ...composerCatalog,
          cores: mergeById(composerCatalog.cores, parsed),
        };
      }
      if (patch.composerPatch.closings?.length) {
        const parsed = patch.composerPatch.closings.map((cl) =>
          ClosingClauseSchema.parse(cl)
        );
        composerCatalog = {
          ...composerCatalog,
          closings: mergeById(composerCatalog.closings, parsed),
        };
      }
      if (patch.composerPatch.proactiveTemplates?.length) {
        const parsed = patch.composerPatch.proactiveTemplates.map((pt) =>
          ProactiveTemplateSchema.parse(pt)
        );
        composerCatalog = {
          ...composerCatalog,
          proactiveTemplates: mergeById(
            composerCatalog.proactiveTemplates,
            parsed
          ),
        };
      }
    }
    if (patch.rumorPatch) {
      if (patch.rumorPatch.ambientRumors?.length) {
        const parsed = patch.rumorPatch.ambientRumors.map((r) =>
          AmbientRumorDefSchema.parse(r)
        );
        rumorCatalog = {
          ...rumorCatalog,
          ambientRumors: mergeById(rumorCatalog.ambientRumors, parsed),
        };
      }
      if (patch.rumorPatch.eventTemplates) {
        const nextTemplates = { ...rumorCatalog.eventTemplates };
        for (const [key, tpl] of Object.entries(
          patch.rumorPatch.eventTemplates
        )) {
          nextTemplates[key] = EventRumorTemplateSchema.parse(tpl);
        }
        rumorCatalog = {
          ...rumorCatalog,
          eventTemplates: nextTemplates,
        };
      }
    }
  }

  const namedActorsById: Record<string, NamedActorRecord> = {};
  const scheduledNpcIds: string[] = [];
  for (const actor of namedActors) {
    namedActorsById[actor.id] = actor;
    const hasWeekly = Boolean(actor.weeklySchedule && actor.weeklySchedule.length > 0);
    const hasLegacy = Boolean(actor.schedule && Object.keys(actor.schedule).length > 0);
    if (hasWeekly || hasLegacy) {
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

  const wayfindingPlacesById: Record<string, WayfindingPlaceRecord> = {};
  for (const place of wayfindingPlaces) {
    wayfindingPlacesById[place.id] = place;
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
    wayfindingPlacesById,
    jobOfficePlaces,
    wayfindingReplies: baseWayfinding.replies,
    defaultGoalRotation: baseLifeMatrix.defaultGoalRotation,
    goalRotationsByNpcId,
    offscreenBeats,
    composerCatalog,
    rumorCatalog,
    transitNetwork,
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

export function getActiveTransitNetwork(): TransitNetworkCatalog {
  return activeContentRegistry.transitNetwork;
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

export function getNpcDialogueVoice(npcId: string): string {
  return (
    activeContentRegistry.namedActorsById[npcId]?.dialogueVoice ??
    'default_cairo'
  );
}

export function isNpcRomanceEligible(npcId: string): boolean {
  return Boolean(
    activeContentRegistry.namedActorsById[npcId]?.romanceEligible
  );
}

export function getDialogueComposerCatalog(): ComposerCatalog {
  return activeContentRegistry.composerCatalog;
}

export function getRumorCatalog(): RumorCatalog {
  return activeContentRegistry.rumorCatalog;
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

export function getWayfindingPlace(
  placeId: string
): WayfindingPlaceRecord | undefined {
  return activeContentRegistry.wayfindingPlacesById[placeId];
}

export function getAllWayfindingPlaces(): WayfindingPlaceRecord[] {
  return Object.values(activeContentRegistry.wayfindingPlacesById);
}

export function getJobOfficePlace(jobId: string | null): string | null {
  if (!jobId) return null;
  return activeContentRegistry.jobOfficePlaces[jobId] ?? null;
}

export function getWayfindingReplies(): WayfindingRepliesRecord {
  return activeContentRegistry.wayfindingReplies;
}

export function getNpcGoalRotation(
  npcId: string
): readonly LifeMatrixGoalTemplate[] {
  return (
    activeContentRegistry.goalRotationsByNpcId[npcId] ??
    activeContentRegistry.defaultGoalRotation
  );
}

export function getOffscreenBeats(): readonly OffscreenBeatDef[] {
  return activeContentRegistry.offscreenBeats;
}
