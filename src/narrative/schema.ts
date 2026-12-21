import { z } from 'zod';

export const DialogueConditionSchema = z.object({
  locations: z.array(z.enum(['street', 'apartment'])).min(1),
  timeSlots: z.array(z.enum(['morning', 'afternoon', 'evening'])).min(1),
  requiresFlags: z.array(z.string()).optional(),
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
  text: z.object({
    ar: z.string().min(1),
    en: z.string().min(1),
  }),
});

export const DialoguePoolSchema = z.object({
  speakerId: z.string().min(1),
  entries: z.array(DialoguePoolEntrySchema).min(1),
});

export type DialoguePoolEntry = z.infer<typeof DialoguePoolEntrySchema>;
export type DialoguePool = z.infer<typeof DialoguePoolSchema>;
