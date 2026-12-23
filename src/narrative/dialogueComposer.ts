import { z } from 'zod';
import {
  CRUSH_STAGE_ORDER,
  SOCIAL_TIER_ORDER,
  type CrushStage,
  type SocialTier,
} from '../sim/social';
import type { RumorRecord } from '../sim/rumors';
import type {
  BilingualText,
  ExpressionId,
  NpcId,
  TimeSlot,
} from '../sim/types';
import { BilingualTextSchema, ExpressionSchema, TimeSlotSchema } from './schema';

/**
 * T-31: Offline "Tiny LLM-Like" Composable Dialogue Engine
 *
 * Inspired by OrionsOS & away-message: synthesizes natural, context-aware
 * bilingual 1947 Cairo utterances by selecting and weaving weighted
 * Opening + Core + Closing clauses based on:
 * - NPC voice persona (from cairo_cast.json)
 * - Derived SocialTier & slow-burn CrushStage
 * - Knowledge fog ({{address}} respects whether NPC knows player's name)
 * - Current timeSlot, location, NPC activity, player job, barber reputation, and live rumors
 * - Anti-repetition memory (`recentClauseIds`) + deterministic seeded sampling
 */

const SocialTierSchema = z.enum([
  'stranger',
  'recognized',
  'acquaintance',
  'neighbor_or_colleague',
  'confidant',
]);

const CrushStageSchema = z.enum([
  'none',
  'noticed',
  'fond',
  'smitten',
  'mutual_spark',
]);

export const OpeningClauseSchema = z.object({
  id: z.string().min(1),
  voices: z.array(z.string().min(1)).default(['any']),
  timeSlots: z.array(TimeSlotSchema).optional(),
  minTier: SocialTierSchema.optional(),
  maxTier: SocialTierSchema.optional(),
  minCrush: CrushStageSchema.optional(),
  weight: z.number().positive(),
  expression: ExpressionSchema.optional(),
  text: BilingualTextSchema,
});

export const CoreClauseSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  voices: z.array(z.string().min(1)).default(['any']),
  timeSlots: z.array(TimeSlotSchema).optional(),
  minTier: SocialTierSchema.optional(),
  maxTier: SocialTierSchema.optional(),
  minCrush: CrushStageSchema.optional(),
  requiresJob: z.boolean().optional(),
  weight: z.number().positive(),
  expression: ExpressionSchema.optional(),
  text: BilingualTextSchema,
});

export const ClosingClauseSchema = z.object({
  id: z.string().min(1),
  voices: z.array(z.string().min(1)).default(['any']),
  timeSlots: z.array(TimeSlotSchema).optional(),
  minTier: SocialTierSchema.optional(),
  maxTier: SocialTierSchema.optional(),
  minCrush: CrushStageSchema.optional(),
  weight: z.number().positive(),
  text: BilingualTextSchema,
});

export const ProactiveChoiceSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  reply: BilingualTextSchema,
  expression: ExpressionSchema,
  familiarityDelta: z.number().default(0),
  affectionDelta: z.number().default(0),
  trustDelta: z.number().default(0),
  respectDelta: z.number().default(0),
  addTag: z.string().min(1).optional(),
});

export const ProactiveTemplateSchema = z.object({
  id: z.string().min(1),
  reason: z.enum(['rumor', 'crush', 'checkin']),
  callout: BilingualTextSchema,
  choices: z.array(ProactiveChoiceSchema).min(1),
});

export const ComposerCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  openings: z.array(OpeningClauseSchema).min(1),
  cores: z.array(CoreClauseSchema).min(1),
  closings: z.array(ClosingClauseSchema).min(1),
  proactiveTemplates: z.array(ProactiveTemplateSchema).default([]),
});

export type OpeningClause = z.infer<typeof OpeningClauseSchema>;
export type CoreClause = z.infer<typeof CoreClauseSchema>;
export type ClosingClause = z.infer<typeof ClosingClauseSchema>;
export type ProactiveChoiceDef = z.infer<typeof ProactiveChoiceSchema>;
export type ProactiveTemplateDef = z.infer<typeof ProactiveTemplateSchema>;
export type ComposerCatalog = z.infer<typeof ComposerCatalogSchema>;

export interface ComposeContext {
  speakerId: NpcId;
  speakerName: BilingualText;
  voice: string;
  address: BilingualText;
  locationName: BilingualText;
  timeSlot: TimeSlot;
  day: number;
  socialTier: SocialTier;
  crushStage: CrushStage;
  npcActivity?: BilingualText;
  playerJobTitle?: BilingualText;
  barberName?: BilingualText;
  activeRumor?: RumorRecord | null;
  preferredTopic?: string;
  recentClauseIds: readonly string[];
  seed: number;
}

export interface ComposedUtterance {
  lineId: string;
  text: BilingualText;
  expression: ExpressionId;
  clauseIds: string[];
  topic: string;
  rumorUsed: RumorRecord | null;
}

function deterministicHash(seed: number, salt: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < salt.length; i += 1) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 100000) / 100000;
}

function matchesCommonFilters(
  clause: {
    voices: string[];
    timeSlots?: TimeSlot[];
    minTier?: SocialTier;
    maxTier?: SocialTier;
    minCrush?: CrushStage;
  },
  ctx: ComposeContext
): boolean {
  if (!clause.voices.includes('any') && !clause.voices.includes(ctx.voice)) {
    return false;
  }
  if (clause.timeSlots && !clause.timeSlots.includes(ctx.timeSlot)) {
    return false;
  }
  if (
    clause.minTier &&
    SOCIAL_TIER_ORDER[ctx.socialTier] < SOCIAL_TIER_ORDER[clause.minTier]
  ) {
    return false;
  }
  if (
    clause.maxTier &&
    SOCIAL_TIER_ORDER[ctx.socialTier] > SOCIAL_TIER_ORDER[clause.maxTier]
  ) {
    return false;
  }
  if (
    clause.minCrush &&
    CRUSH_STAGE_ORDER[ctx.crushStage] < CRUSH_STAGE_ORDER[clause.minCrush]
  ) {
    return false;
  }
  return true;
}

function weightedPick<T extends { id: string; weight: number }>(
  items: readonly T[],
  recentClauseIds: readonly string[],
  seed: number,
  salt: string,
  extraWeight?: (item: T) => number
): T {
  const scored = items.map((item) => {
    const base = item.weight + (extraWeight ? extraWeight(item) : 0);
    const penalty = recentClauseIds.includes(item.id) ? 0.25 : 1;
    return { item, w: Math.max(0.1, base * penalty) };
  });
  const total = scored.reduce((sum, entry) => sum + entry.w, 0);
  let target = deterministicHash(seed, salt) * total;
  for (const entry of scored) {
    target -= entry.w;
    if (target <= 0) return entry.item;
  }
  return scored[scored.length - 1].item;
}

export function interpolateComposerTokens(
  text: BilingualText,
  tokens: Record<string, BilingualText | undefined>
): BilingualText {
  const replaceForLang = (raw: string, lang: 'ar' | 'en'): string =>
    raw.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
      const val = tokens[key];
      return val ? val[lang] : '';
    });

  return {
    ar: replaceForLang(text.ar, 'ar').replace(/\s+/g, ' ').trim(),
    en: replaceForLang(text.en, 'en').replace(/\s+/g, ' ').trim(),
  };
}

/**
 * Synthesizes a dynamic bilingual 1947 Cairo NPC utterance from Opening + Core + Closing.
 */
export function composeNpcUtterance(
  catalog: ComposerCatalog,
  ctx: ComposeContext
): ComposedUtterance {
  const openingCandidates = catalog.openings.filter((o) =>
    matchesCommonFilters(o, ctx)
  );
  const opening = weightedPick(
    openingCandidates.length > 0 ? openingCandidates : catalog.openings,
    ctx.recentClauseIds,
    ctx.seed,
    `open:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (o) => {
      let bonus = 0;
      if (o.voices.includes(ctx.voice)) bonus += 4;
      if (o.minCrush && ctx.crushStage !== 'none') bonus += 6;
      return bonus;
    }
  );

  const coreCandidates = catalog.cores.filter((c) => {
    if (!matchesCommonFilters(c, ctx)) return false;
    if (c.topic === 'rumor' && !ctx.activeRumor) return false;
    if (c.topic === 'activity_remark' && !ctx.npcActivity) return false;
    if (c.topic === 'player_career' && !ctx.playerJobTitle) return false;
    if (c.requiresJob && !ctx.playerJobTitle) return false;
    if (c.topic === 'barber_gossip' && !ctx.barberName) return false;
    if (c.topic === 'crush_hint' && ctx.crushStage === 'none') return false;
    return true;
  });

  const corePool =
    coreCandidates.length > 0
      ? coreCandidates
      : catalog.cores.filter(
          (c) => c.topic === 'location_mood' || c.topic === 'activity_remark'
        );

  const core = weightedPick(
    corePool.length > 0 ? corePool : catalog.cores,
    ctx.recentClauseIds,
    ctx.seed + 17,
    `core:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (c) => {
      let bonus = 0;
      if (ctx.preferredTopic && c.topic === ctx.preferredTopic) bonus += 40;
      if (c.voices.includes(ctx.voice)) bonus += 4;
      if (c.topic === 'rumor' && ctx.activeRumor && ctx.activeRumor.heat >= 65) {
        bonus += 10;
      }
      if (c.topic === 'crush_hint' && ctx.crushStage !== 'none') {
        bonus += 8;
      }
      return bonus;
    }
  );

  const closingCandidates = catalog.closings.filter((cl) =>
    matchesCommonFilters(cl, ctx)
  );
  const closing = weightedPick(
    closingCandidates.length > 0 ? closingCandidates : catalog.closings,
    ctx.recentClauseIds,
    ctx.seed + 31,
    `close:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (cl) => (cl.minCrush && ctx.crushStage !== 'none' ? 5 : 0)
  );

  const tokens: Record<string, BilingualText | undefined> = {
    address: ctx.address,
    speaker: ctx.speakerName,
    location: ctx.locationName,
    activity: ctx.npcActivity,
    jobTitle: ctx.playerJobTitle,
    barberName: ctx.barberName,
    rumorText: ctx.activeRumor?.text,
  };

  const openText = interpolateComposerTokens(opening.text, tokens);
  const coreText = interpolateComposerTokens(core.text, tokens);
  const closeText = interpolateComposerTokens(closing.text, tokens);

  const fullText: BilingualText = {
    ar: `${openText.ar} ${coreText.ar} ${closeText.ar}`.replace(/\s+/g, ' ').trim(),
    en: `${openText.en} ${coreText.en} ${closeText.en}`.replace(/\s+/g, ' ').trim(),
  };

  const expression: ExpressionId =
    core.expression ?? opening.expression ?? 'smile_warm';

  return {
    lineId: `composed_${ctx.speakerId}_${opening.id}_${core.id}_${ctx.seed}`,
    text: fullText,
    expression,
    clauseIds: [opening.id, core.id, closing.id],
    topic: core.topic,
    rumorUsed: core.topic === 'rumor' ? (ctx.activeRumor ?? null) : null,
  };
}

export function getProactiveTemplate(
  catalog: ComposerCatalog,
  reason: 'rumor' | 'crush' | 'checkin'
): ProactiveTemplateDef | undefined {
  return catalog.proactiveTemplates.find((t) => t.reason === reason);
}
