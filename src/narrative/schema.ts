import { z } from 'zod';

export const TimeSlotSchema = z.enum([
  'morning',
  'commute',
  'work',
  'evening',
  'night',
]);

export const BilingualTextSchema = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

export const DialogueConditionSchema = z.object({
  locations: z.array(z.enum(['street', 'apartment'])).min(1),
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
  expression: z.enum(['smile_warm', 'curious', 'knowing', 'encouraging']),
  text: BilingualTextSchema,
});

export const DialoguePoolSchema = z.object({
  speakerId: z.string().min(1),
  entries: z.array(DialoguePoolEntrySchema).min(1),
});

export const JobDefinitionSchema = z.object({
  id: z.string().min(1),
  flag: z.string().min(1),
  dailyWagePiasters: z.number().int().positive(),
  energyCost: z.number().int().positive(),
  commuteMinutes: z.number().int().positive(),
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
  expression: z.enum(['smile_warm', 'curious', 'knowing', 'encouraging']),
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
        id: z.enum(['brass_lamp', 'bookshelf', 'gramophone']),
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
export type NewspaperContent = z.infer<typeof NewspaperContentSchema>;
export type OfficeContent = z.infer<typeof OfficeContentSchema>;
