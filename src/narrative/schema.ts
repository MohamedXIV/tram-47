import { z } from 'zod';

export const DistrictIdSchema = z.enum([
  'sayeda_zeinab',
  'bulaq',
  'effendiya_tram47',
  'abdeen_downtown',
  'abbasiya',
  'garden_city_zamalek',
]);

export const LocationSchema = z.string().min(1);

export const TimeSlotSchema = z.enum([
  'morning',
  'commute',
  'work',
  'evening',
  'night',
]);

export const ExpressionSchema = z.enum([
  'smile_warm',
  'curious',
  'knowing',
  'encouraging',
]);

export const BilingualTextSchema = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

export const Point2DSchema = z.object({
  x: z.number(),
  z: z.number(),
});

export const PropertyUnitSchema = z.object({
  id: z.string().min(1),
  districtId: DistrictIdSchema,
  streetAddress: BilingualTextSchema,
  name: BilingualTextSchema,
  district: BilingualTextSchema,
  description: BilingualTextSchema,
  weeklyRentPiasters: z.number().int().nonnegative(),
  moveInDepositPiasters: z.number().int().nonnegative(),
  purchasePricePiasters: z.number().int().positive(),
  sceneBinding: z.object({
    exteriorLocation: LocationSchema,
    hubLocation: LocationSchema.optional(),
    interiorLocation: LocationSchema.optional(),
  }),
  residential: z
    .object({
      rooms: z.number().int().positive(),
      comfort: z.number().min(1).max(100),
      prestige: z.number().min(1).max(100),
      maxOccupants: z.number().int().positive(),
    })
    .optional(),
  commercial: z
    .object({
      category: z.enum([
        'books_records',
        'spices_groceries',
        'haberdashery',
        'workshop',
        'tailor_atelier',
      ]),
      footTraffic: z.number().min(1).max(100),
      shelfCapacity: z.number().int().positive(),
      stockUnitCostPiasters: z.number().int().positive(),
      retailPricePiasters: z.number().int().positive(),
      dailyEnergyCost: z.number().int().positive(),
    })
    .optional(),
  sublet: z
    .object({
      eligibleForSublet: z.boolean(),
      expectedWeeklyRentPiasters: z.number().int().positive(),
      maintenanceWeeklyPiasters: z.number().int().nonnegative(),
    })
    .optional(),
});

export const PropertyCatalogSchema = z.object({
  properties: z.array(PropertyUnitSchema).min(1),
});

export const DialogueConditionSchema = z.object({
  locations: z.array(LocationSchema).min(1),
  timeSlots: z.array(TimeSlotSchema).min(1),
  requiresFlags: z.array(z.string()).optional(),
  excludesFlags: z.array(z.string()).optional(),
  minDay: z.number().int().positive().optional(),
  maxDay: z.number().int().positive().optional(),
});

export const DialoguePoolEntrySchema = z.object({
  id: z.string().min(1),
  speaker: z.string().min(1),
  act: z.string().min(1),
  conditions: DialogueConditionSchema,
  weights: z.object({
    base: z.number().positive(),
    moodBonus: z.record(z.number()).optional(),
  }),
  cooldownDays: z.number().int().nonnegative(),
  expression: ExpressionSchema,
  text: BilingualTextSchema,
});

export const DialoguePoolSchema = z.object({
  speakerId: z.string().min(1),
  entries: z.array(DialoguePoolEntrySchema).min(1),
});

export const BeliefConditionSchema = z.object({
  observerId: z.string().min(1),
  proposition: z.string().min(1),
  value: z.union([z.string(), z.boolean(), z.number()]).optional(),
});

export const NarrativeEffectSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('add_flag'),
    flag: z.string().min(1),
  }),
  z.object({
    type: z.literal('record_belief'),
    observerId: z.string().min(1),
    proposition: z.string().min(1),
    value: z.union([z.string(), z.boolean(), z.number()]),
    source: z.enum(['witnessed', 'told', 'newspaper', 'rumor']),
    confidence: z.number().min(0).max(1).optional(),
  }),
  z.object({
    type: z.literal('adjust_relationship'),
    fromId: z.string().min(1),
    toId: z.string().min(1),
    familiarityDelta: z.number().int().optional(),
    affectionDelta: z.number().int().optional(),
    trustDelta: z.number().int().optional(),
    respectDelta: z.number().int().optional(),
    addTag: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('adjust_energy'),
    delta: z.number().int(),
  }),
  z.object({
    type: z.literal('adjust_piasters'),
    delta: z.number().int(),
  }),
]);

export const StoryletChoiceSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  reply: BilingualTextSchema,
  replyExpression: ExpressionSchema,
  effects: z.array(NarrativeEffectSchema).default([]),
});

export const StoryletSchema = z.object({
  id: z.string().min(1),
  speaker: z.string().min(1),
  priority: z.number(),
  once: z.boolean().default(true),
  expression: ExpressionSchema,
  conditions: z.object({
    locations: z.array(LocationSchema).min(1),
    timeSlots: z.array(TimeSlotSchema).min(1),
    requiresFlags: z.array(z.string()).optional(),
    requiresAnyFlags: z.array(z.string()).optional(),
    excludesFlags: z.array(z.string()).optional(),
    requiresBeliefs: z.array(BeliefConditionSchema).optional(),
    excludesBeliefs: z.array(BeliefConditionSchema).optional(),
    minDay: z.number().int().positive().optional(),
  }),
  opening: BilingualTextSchema,
  choices: z.array(StoryletChoiceSchema).min(1),
});

export const StoryletCatalogSchema = z.object({
  storylets: z.array(StoryletSchema).min(1),
});

export const JobDefinitionSchema = z.object({
  id: z.string().min(1),
  flag: z.string().min(1),
  dailyWagePiasters: z.number().int().positive(),
  energyCost: z.number().int().positive(),
  commuteMinutes: z.number().int().positive(),
  officeLocationId: LocationSchema.optional(),
  officeTransitStopId: z.string().min(1).optional(),
  supervisorNpcId: z.string().min(1).optional(),
  officeDistrict: BilingualTextSchema,
  title: BilingualTextSchema,
  employer: BilingualTextSchema,
  summary: BilingualTextSchema,
  requirements: BilingualTextSchema,
});

export const JobCatalogSchema = z.object({
  jobs: z.array(JobDefinitionSchema).min(1),
});

export const NewspaperContentSchema = z.object({
  masthead: z.object({
    title: BilingualTextSchema,
    motto: BilingualTextSchema,
    editionPrice: BilingualTextSchema,
  }),
  leadStories: z
    .array(
      z.object({
        id: z.string().min(1),
        requiresFlags: z.array(z.string()).optional(),
        priority: z.number(),
        kicker: BilingualTextSchema,
        headline: BilingualTextSchema,
        body: BilingualTextSchema,
      })
    )
    .min(1),
  briefs: z.array(
    z.object({
      id: z.string().min(1),
      headline: BilingualTextSchema,
      text: BilingualTextSchema,
    })
  ),
  ads: z.array(
    z.object({
      id: z.string().min(1),
      category: BilingualTextSchema,
      title: BilingualTextSchema,
      detail: BilingualTextSchema,
    })
  ),
});

export const OfficeDossierSchema = z.object({
  id: z.string().min(1),
  jobId: z.string().min(1),
  refCode: z.string().min(1),
  title: BilingualTextSchema,
  sender: BilingualTextSchema,
  body: BilingualTextSchema,
  stampLabel: BilingualTextSchema,
  correctAction: z.enum(['approve', 'reject']),
  reason: BilingualTextSchema,
});

export const OfficeInterruptionSchema = z.object({
  id: z.string().min(1),
  speakerId: z.string().min(1),
  expression: ExpressionSchema,
  line: BilingualTextSchema,
  choices: z
    .array(
      z.object({
        id: z.string().min(1),
        label: BilingualTextSchema,
        reply: BilingualTextSchema,
        bonusPiasters: z.number().int(),
        energyDelta: z.number().int(),
      })
    )
    .min(2),
});

export const OfficeContentSchema = z.object({
  speakers: z.record(
    z.object({
      name: BilingualTextSchema,
      title: BilingualTextSchema,
    })
  ),
  dossiers: z.array(OfficeDossierSchema).min(1),
  interruptions: z.array(OfficeInterruptionSchema).min(1),
});

export const FurnitureShopCatalogSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        pricePiasters: z.number().int().positive(),
        defaultX: z.number().finite(),
        defaultZ: z.number().finite(),
        name: BilingualTextSchema,
        description: BilingualTextSchema,
      })
    )
    .min(1),
});

export type DialoguePoolEntry = z.infer<typeof DialoguePoolEntrySchema>;
export type DialoguePool = z.infer<typeof DialoguePoolSchema>;
export type Storylet = z.infer<typeof StoryletSchema>;
export type StoryletChoice = z.infer<typeof StoryletChoiceSchema>;
export type StoryletCatalog = z.infer<typeof StoryletCatalogSchema>;
export type NewspaperContent = z.infer<typeof NewspaperContentSchema>;
export type OfficeContent = z.infer<typeof OfficeContentSchema>;
