import { z } from 'zod';
import type { NpcMemoryEventKind } from '../sim/npcMemory';
import type { RumorRecord } from '../sim/rumors';
import {
  CRUSH_STAGE_ORDER,
  SOCIAL_TIER_ORDER,
  type CrushStage,
  type SocialTier,
} from '../sim/social';
import type {
  BilingualText,
  ExpressionId,
  NpcId,
  TimeSlot,
} from '../sim/types';
import { BilingualTextSchema, ExpressionSchema, TimeSlotSchema } from './schema';

/**
 * Epistemic, Memory-Aware Composable Dialogue Engine (1947 Cairo)
 *
 * Every utterance respects strict epistemic & relationship invariants:
 * - First-ever meeting (`hasMetBefore === false`): authentic 1947 polite reserve;
 *   NEVER claims familiarity, NEVER calls the player a neighbor, NEVER mentions
 *   the player's job, NEVER whispers "between us".
 * - Returning meetings (`hasMetBefore === true`): dynamically weaves genuine NPC
 *   memories (where you first met, exchanged names, used their service, asked
 *   directions), their own live schedule/next destination, and facts they ACTUALLY
 *   learned (`knowsPlayerName`, `knowsPlayerJob`, `knowsPlayerIsNeighbor`).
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

const MemoryEventKindSchema = z.enum([
  'first_meeting',
  'exchanged_names',
  'player_shared_job',
  'player_shared_residence',
  'asked_directions',
  'used_service',
  'shared_rumor',
]);

const EpistemicFilterFields = {
  firstMeetingOnly: z.boolean().optional(),
  requiresMetBefore: z.boolean().optional(),
  requiresKnowsName: z.boolean().optional(),
  requiresKnowsJob: z.boolean().optional(),
  requiresKnowsIsNeighbor: z.boolean().optional(),
  requiresMemoryEvent: MemoryEventKindSchema.optional(),
  requiresNextDestination: z.boolean().optional(),
};

export const OpeningClauseSchema = z.object({
  id: z.string().min(1),
  voices: z.array(z.string().min(1)).default(['any']),
  timeSlots: z.array(TimeSlotSchema).optional(),
  minTier: SocialTierSchema.optional(),
  maxTier: SocialTierSchema.optional(),
  minCrush: CrushStageSchema.optional(),
  ...EpistemicFilterFields,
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
  ...EpistemicFilterFields,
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
  ...EpistemicFilterFields,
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
  /** Whether this NPC has EVER spoken with the player before (defaults false if omitted and stranger) */
  hasMetBefore?: boolean;
  /** Whether this NPC has learned the player's name */
  knowsPlayerName?: boolean;
  /** Whether this NPC has actually learned the player's job */
  knowsPlayerJob?: boolean;
  /** Whether this NPC knows where the player lives AND shares their building/district */
  knowsPlayerIsNeighbor?: boolean;
  /** Episodic memory event kinds this specific NPC remembers about the player */
  memoryEvents?: readonly NpcMemoryEventKind[];
  /** Where this NPC remembers first meeting the player */
  firstMetLocationName?: BilingualText;
  /** This NPC's real upcoming destination from their live schedule */
  nextDestinationName?: BilingualText;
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

interface CommonClauseFilters {
  voices: string[];
  timeSlots?: TimeSlot[];
  minTier?: SocialTier;
  maxTier?: SocialTier;
  minCrush?: CrushStage;
  firstMeetingOnly?: boolean;
  requiresMetBefore?: boolean;
  requiresKnowsName?: boolean;
  requiresKnowsJob?: boolean;
  requiresKnowsIsNeighbor?: boolean;
  requiresMemoryEvent?: NpcMemoryEventKind;
  requiresNextDestination?: boolean;
}

function resolveEffectiveHasMet(ctx: ComposeContext): boolean {
  if (typeof ctx.hasMetBefore === 'boolean') return ctx.hasMetBefore;
  // Backwards-compatible default for synthetic unit tests: non-stranger implies met before
  return SOCIAL_TIER_ORDER[ctx.socialTier] >= SOCIAL_TIER_ORDER.recognized;
}

function matchesCommonFilters(
  clause: CommonClauseFilters,
  ctx: ComposeContext
): boolean {
  const hasMet = resolveEffectiveHasMet(ctx);
  const knowsName = Boolean(ctx.knowsPlayerName);
  const knowsJob = Boolean(ctx.knowsPlayerJob);
  const knowsNeighbor = Boolean(ctx.knowsPlayerIsNeighbor);
  const memoryEvents = ctx.memoryEvents ?? [];

  if (clause.firstMeetingOnly && hasMet) {
    return false;
  }
  if (clause.requiresMetBefore && !hasMet) {
    return false;
  }
  if (clause.requiresKnowsName && !knowsName) {
    return false;
  }
  if (clause.requiresKnowsJob && !knowsJob) {
    return false;
  }
  if (clause.requiresKnowsIsNeighbor && !knowsNeighbor) {
    return false;
  }
  if (
    clause.requiresMemoryEvent &&
    !memoryEvents.includes(clause.requiresMemoryEvent)
  ) {
    return false;
  }
  if (clause.requiresNextDestination && !ctx.nextDestinationName) {
    return false;
  }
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

function isFirstMeetingSafe(clause: CommonClauseFilters): boolean {
  if (clause.requiresMetBefore) return false;
  if (clause.requiresKnowsName) return false;
  if (clause.requiresKnowsJob) return false;
  if (clause.requiresKnowsIsNeighbor) return false;
  if (clause.requiresMemoryEvent) return false;
  if (clause.minTier && clause.minTier !== 'stranger') return false;
  if (clause.minCrush && clause.minCrush !== 'none') return false;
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
 * Synthesizes a dynamic bilingual 1947 Cairo NPC utterance from Opening + Core + Closing,
 * strictly respecting first-meeting reserve, episodic memory, and epistemic knowledge.
 */
export function composeNpcUtterance(
  catalog: ComposerCatalog,
  ctx: ComposeContext
): ComposedUtterance {
  const hasMet = resolveEffectiveHasMet(ctx);

  const openingCandidates = catalog.openings.filter((o) =>
    matchesCommonFilters(o, ctx)
  );
  const safeOpeningFallback = catalog.openings.filter((o) =>
    hasMet ? !o.firstMeetingOnly : isFirstMeetingSafe(o)
  );
  const openingPool =
    openingCandidates.length > 0
      ? openingCandidates
      : safeOpeningFallback.length > 0
        ? safeOpeningFallback
        : catalog.openings;

  const opening = weightedPick(
    openingPool,
    ctx.recentClauseIds,
    ctx.seed,
    `open:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (o) => {
      let bonus = 0;
      if (!hasMet && o.firstMeetingOnly) bonus += 20;
      if (o.voices.includes(ctx.voice)) bonus += 4;
      if (o.minCrush && ctx.crushStage !== 'none') bonus += 6;
      return bonus;
    }
  );

  const coreCandidates = catalog.cores.filter((c) => {
    if (!matchesCommonFilters(c, ctx)) return false;
    if (c.topic === 'rumor') {
      if (!ctx.activeRumor) return false;
      // Strangers on first meeting don't spontaneously gossip unless player explicitly asked
      if (!hasMet && ctx.preferredTopic !== 'rumor') return false;
    }
    if (c.topic === 'activity_remark' && !ctx.npcActivity) return false;
    if (c.topic === 'own_destination' && !ctx.nextDestinationName) return false;
    if (c.topic === 'memory_recall' && !hasMet) return false;
    if (c.topic === 'memory_first_met' && (!hasMet || !ctx.firstMetLocationName)) {
      return false;
    }
    if (c.topic === 'player_career') {
      if (!ctx.playerJobTitle) return false;
      if (!ctx.knowsPlayerJob) return false;
    }
    if (c.requiresJob && (!ctx.playerJobTitle || !ctx.knowsPlayerJob)) {
      return false;
    }
    if (c.topic === 'barber_gossip' && !ctx.barberName) return false;
    if (c.topic === 'crush_hint' && (ctx.crushStage === 'none' || !hasMet)) {
      return false;
    }
    return true;
  });

  const safeCoreFallback = catalog.cores.filter(
    (c) =>
      (c.topic === 'location_mood' || c.topic === 'activity_remark') &&
      (hasMet ? !c.firstMeetingOnly : isFirstMeetingSafe(c))
  );

  const corePool =
    coreCandidates.length > 0
      ? coreCandidates
      : safeCoreFallback.length > 0
        ? safeCoreFallback
        : catalog.cores.filter((c) => isFirstMeetingSafe(c));

  const core = weightedPick(
    corePool.length > 0 ? corePool : catalog.cores,
    ctx.recentClauseIds,
    ctx.seed + 17,
    `core:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (c) => {
      let bonus = 0;
      if (ctx.preferredTopic && c.topic === ctx.preferredTopic) bonus += 50;
      if (!hasMet && c.firstMeetingOnly) bonus += 18;
      if (c.voices.includes(ctx.voice)) bonus += 4;
      if (c.requiresMemoryEvent) bonus += 8;
      if (c.requiresKnowsIsNeighbor && ctx.knowsPlayerIsNeighbor) bonus += 8;
      if (c.topic === 'own_destination' && ctx.nextDestinationName) bonus += 6;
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
  const safeClosingFallback = catalog.closings.filter((cl) =>
    hasMet ? !cl.firstMeetingOnly : isFirstMeetingSafe(cl)
  );
  const closingPool =
    closingCandidates.length > 0
      ? closingCandidates
      : safeClosingFallback.length > 0
        ? safeClosingFallback
        : catalog.closings;

  const closing = weightedPick(
    closingPool,
    ctx.recentClauseIds,
    ctx.seed + 31,
    `close:${ctx.speakerId}:${ctx.day}:${ctx.timeSlot}`,
    (cl) => {
      let bonus = 0;
      if (!hasMet && cl.firstMeetingOnly) bonus += 15;
      if (cl.minCrush && ctx.crushStage !== 'none') bonus += 5;
      return bonus;
    }
  );

  const tokens: Record<string, BilingualText | undefined> = {
    address: ctx.address,
    speaker: ctx.speakerName,
    location: ctx.locationName,
    activity: ctx.npcActivity,
    jobTitle: ctx.playerJobTitle,
    barberName: ctx.barberName,
    rumorText: ctx.activeRumor?.text,
    firstMetLocation: ctx.firstMetLocationName,
    nextDestination: ctx.nextDestinationName,
  };

  const openText = interpolateComposerTokens(opening.text, tokens);
  const coreText = interpolateComposerTokens(core.text, tokens);
  const closeText = interpolateComposerTokens(closing.text, tokens);

  const fullText: BilingualText = {
    ar: `${openText.ar} ${coreText.ar} ${closeText.ar}`.replace(/\s+/g, ' ').trim(),
    en: `${openText.en} ${coreText.en} ${closeText.en}`.replace(/\s+/g, ' ').trim(),
  };

  const expression: ExpressionId =
    core.expression ?? opening.expression ?? 'curious';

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
