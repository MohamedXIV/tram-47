import { z } from 'zod';
import { normalizeMinuteOfDay } from '../sim/clock';
import type {
  NpcFollowUpHook,
  NpcFollowUpHookKind,
  NpcMemoryEventKind,
} from '../sim/npcMemory';
import type { RumorRecord } from '../sim/rumors';
import {
  CRUSH_STAGE_ORDER,
  isSocialTierAtLeast,
  SOCIAL_TIER_ORDER,
  type CrushStage,
  type SocialTier,
} from '../sim/social';
import type {
  BilingualText,
  ExpressionId,
  LocationId,
  NpcId,
  NpcMood,
  TimeSlot,
} from '../sim/types';
import { BilingualTextSchema, ExpressionSchema, TimeSlotSchema } from './schema';

/**
 * Tiny LLM-Like Procedural Discourse, Lexical Grammar & Memory-Aware Dialogue Engine (1947 Cairo)
 *
 * Replaces flat repetitive string selection with a 4-slot hierarchical discourse planner:
 *   [Opening / Salutation] + [Optional Mood/Time/Location Bridge] + [Core Topic] + [Closing / Parting Cadence]
 * backed by recursive Tracery-style lexical grammar expansion (`#lexicon_slot#` and `[optA|optB|optC]`),
 * 8-factor context scoring (`SocialTier`, `NpcMood`, fine-grained `DayPhase` + Friday,
 * `LocationCategory`, `CurrentActivity`, `FollowUpHooks`, `Milestones`, `CrushStage`),
 * and strict per-NPC anti-repetition memory so characters never repeat phrases back-to-back.
 *
 * Epistemic & Era Laws:
 * - First-ever meeting (`hasMetBefore === false`): authentic 1947 polite reserve;
 *   NEVER claims familiarity, NEVER calls the player a neighbor, NEVER mentions the player's job.
 * - Stateful Follow-Up Hooks (`composeMemoryFollowUpUtterance`): generates tier-scaled interactive
 *   follow-up conversations with reply choices that shift relationships and permanently resolve the hook.
 */

export type DayPhase =
  | 'dawn'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'evening'
  | 'night';

export type LocationCategory =
  | 'alley'
  | 'avenue'
  | 'staircase'
  | 'shop'
  | 'pension'
  | 'office'
  | 'home';

export function deriveDayPhase(
  minuteOfDay?: number,
  fallbackSlot?: TimeSlot
): DayPhase {
  if (typeof minuteOfDay === 'number' && Number.isFinite(minuteOfDay)) {
    const m = normalizeMinuteOfDay(minuteOfDay);
    if (m < 420) return 'dawn'; // 00:00 - 06:59
    if (m < 660) return 'morning'; // 07:00 - 10:59
    if (m < 870) return 'midday'; // 11:00 - 14:29
    if (m < 1050) return 'afternoon'; // 14:30 - 17:29
    if (m < 1260) return 'evening'; // 17:30 - 20:59
    return 'night'; // 21:00 - 23:59
  }
  switch (fallbackSlot) {
    case 'morning':
      return 'morning';
    case 'commute':
      return 'morning';
    case 'work':
      return 'midday';
    case 'evening':
      return 'evening';
    case 'night':
      return 'night';
    default:
      return 'morning';
  }
}

export function deriveLocationCategory(
  location?: LocationId,
  meta?: {
    isExterior?: boolean;
    venueKind?: string;
    sceneArchetype?: string;
  }
): LocationCategory {
  if (!location) return 'avenue';
  if (location === 'alley') return 'alley';
  if (location === 'staircase') return 'staircase';
  if (location === 'pension_elwadi' || location === 'pension_room') {
    return 'pension';
  }
  if (meta?.isExterior) return 'avenue';
  const vKind = meta?.venueKind;
  if (
    vKind === 'office_archives' ||
    vKind === 'office_accounts' ||
    vKind === 'office_press' ||
    location.includes('office')
  ) {
    return 'office';
  }
  if (vKind === 'pension_lobby' || vKind === 'pension_room') return 'pension';
  if (
    vKind === 'npc_home' ||
    meta?.sceneArchetype === 'residence_hara' ||
    meta?.sceneArchetype === 'residence_apartment' ||
    meta?.sceneArchetype === 'residence_villa' ||
    location === 'apartment' ||
    location.startsWith('home_')
  ) {
    return 'home';
  }
  if (
    location === 'street' ||
    location === 'downtown_square' ||
    location === 'villa_garden'
  ) {
    return 'avenue';
  }
  return 'shop';
}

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

const NpcMoodSchema = z.enum([
  'energetic',
  'content',
  'busy_focused',
  'tired',
  'sociable',
  'relaxed_friday',
]);

const DayPhaseSchema = z.enum([
  'dawn',
  'morning',
  'midday',
  'afternoon',
  'evening',
  'night',
]);

const LocationCategorySchema = z.enum([
  'alley',
  'avenue',
  'staircase',
  'shop',
  'pension',
  'office',
  'home',
]);

const MemoryEventKindSchema = z.enum([
  'first_meeting',
  'exchanged_names',
  'player_shared_job',
  'player_shared_residence',
  'asked_directions',
  'used_service',
  'shared_rumor',
  'booked_pension',
  'leased_property',
  'invited_to_home',
  'resolved_followup',
]);

const EpistemicFilterFields = {
  firstMeetingOnly: z.boolean().optional(),
  requiresMetBefore: z.boolean().optional(),
  requiresKnowsName: z.boolean().optional(),
  requiresKnowsJob: z.boolean().optional(),
  requiresKnowsIsNeighbor: z.boolean().optional(),
  requiresMemoryEvent: MemoryEventKindSchema.optional(),
  requiresNextDestination: z.boolean().optional(),
  moods: z.array(NpcMoodSchema).optional(),
  dayPhases: z.array(DayPhaseSchema).optional(),
  locationCategories: z.array(LocationCategorySchema).optional(),
  fridayOnly: z.boolean().optional(),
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

export const BridgeClauseSchema = z.object({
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
  reason: z.enum([
    'shop_welcome',
    'memory_followup',
    'milestone_congrats',
    'rumor',
    'crush',
    'checkin',
  ]),
  callout: BilingualTextSchema,
  choices: z.array(ProactiveChoiceSchema).min(1),
});

export const MemoryFollowUpTemplateSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'directions_followup',
    'milestone_congrats',
    'lodging_checkin',
    'service_followup',
  ]),
  expression: ExpressionSchema.default('curious'),
  politePrompt: BilingualTextSchema,
  deepPrompt: BilingualTextSchema,
  choices: z.array(ProactiveChoiceSchema).min(2),
});

export const ComposerCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  lexicon: z.record(z.string(), z.array(BilingualTextSchema).min(1)).default({}),
  openings: z.array(OpeningClauseSchema).min(1),
  bridges: z.array(BridgeClauseSchema).default([]),
  cores: z.array(CoreClauseSchema).min(1),
  closings: z.array(ClosingClauseSchema).min(1),
  proactiveTemplates: z.array(ProactiveTemplateSchema).default([]),
  memoryFollowUpTemplates: z.array(MemoryFollowUpTemplateSchema).default([]),
});

export type OpeningClause = z.infer<typeof OpeningClauseSchema>;
export type BridgeClause = z.infer<typeof BridgeClauseSchema>;
export type CoreClause = z.infer<typeof CoreClauseSchema>;
export type ClosingClause = z.infer<typeof ClosingClauseSchema>;
export type ProactiveChoiceDef = z.infer<typeof ProactiveChoiceSchema>;
export type ProactiveTemplateDef = z.infer<typeof ProactiveTemplateSchema>;
export type MemoryFollowUpTemplateDef = z.infer<
  typeof MemoryFollowUpTemplateSchema
>;
export type ComposerCatalog = z.infer<typeof ComposerCatalogSchema>;

export interface ComposeContext {
  speakerId: NpcId;
  speakerName: BilingualText;
  voice: string;
  address: BilingualText;
  locationName: BilingualText;
  locationId?: LocationId;
  locationCategory?: LocationCategory;
  timeSlot: TimeSlot;
  minuteOfDay?: number;
  dayPhase?: DayPhase;
  isFriday?: boolean;
  npcMood?: NpcMood;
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
  /** Global recent clause IDs (legacy/shared) */
  recentClauseIds: readonly string[];
  /** Per-NPC recent clause IDs for strict anti-repetition */
  npcRecentClauseIds?: readonly string[];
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

export interface ComposedMemoryFollowUp {
  lineId: string;
  hookId: string;
  hookKind: NpcFollowUpHookKind;
  text: BilingualText;
  expression: ExpressionId;
  isDeepVariant: boolean;
  choices: ProactiveChoiceDef[];
}

function deterministicHash(seed: number, salt: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < salt.length; i += 1) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 100000) / 100000;
}

/**
 * Recursive Tracery-style bilingual grammar expansion:
 * - `#slot_key#` expands from `lexicon[slot_key]` (aligned index for AR and EN!)
 * - `[optA|optB|optC]` expands inline pipe-delimited lexical alternatives deterministically
 */
export function expandGrammarText(
  text: BilingualText,
  lexicon: Record<string, readonly BilingualText[]>,
  seed: number,
  salt: string,
  maxDepth = 3
): BilingualText {
  let ar = text.ar;
  let en = text.en;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    let changed = false;

    // 1. Expand #slot# tokens with synchronized pick across AR & EN
    const slotRegex = /#([a-zA-Z0-9_]+)#/g;
    const matchedSlots = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = slotRegex.exec(ar)) !== null) matchedSlots.add(m[1]);
    slotRegex.lastIndex = 0;
    while ((m = slotRegex.exec(en)) !== null) matchedSlots.add(m[1]);

    if (matchedSlots.size > 0) {
      let slotIdx = 0;
      for (const slotKey of matchedSlots) {
        const bank = lexicon[slotKey];
        if (!bank || bank.length === 0) continue;
        const pickIndex = Math.floor(
          deterministicHash(seed + depth * 37 + slotIdx * 13, `${salt}:${slotKey}`) *
            bank.length
        );
        const chosen = bank[pickIndex % bank.length];
        const re = new RegExp(`#${slotKey}#`, 'g');
        ar = ar.replace(re, chosen.ar);
        en = en.replace(re, chosen.en);
        changed = true;
        slotIdx += 1;
      }
    }

    // 2. Expand inline [a|b|c] variations independently per language string
    const expandInline = (raw: string, langSalt: string): string => {
      let idx = 0;
      return raw.replace(/\[([^\[\]]+\|[^\[\]]+)\]/g, (_full, body: string) => {
        const parts = body.split('|').map((p) => p.trim());
        if (parts.length === 0) return '';
        const pick = Math.floor(
          deterministicHash(seed + depth * 53 + idx * 19, `${salt}:${langSalt}:${idx}`) *
            parts.length
        );
        idx += 1;
        changed = true;
        return parts[pick % parts.length];
      });
    };

    ar = expandInline(ar, 'ar');
    en = expandInline(en, 'en');

    if (!changed) break;
  }

  return {
    ar: ar.replace(/\s+/g, ' ').trim(),
    en: en.replace(/\s+/g, ' ').trim(),
  };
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
  moods?: NpcMood[];
  dayPhases?: DayPhase[];
  locationCategories?: LocationCategory[];
  fridayOnly?: boolean;
}

function resolveEffectiveHasMet(ctx: ComposeContext): boolean {
  if (typeof ctx.hasMetBefore === 'boolean') return ctx.hasMetBefore;
  return SOCIAL_TIER_ORDER[ctx.socialTier] >= SOCIAL_TIER_ORDER.recognized;
}

function matchesCommonFilters(
  clause: CommonClauseFilters,
  ctx: ComposeContext,
  dayPhase: DayPhase,
  locationCategory: LocationCategory
): boolean {
  const hasMet = resolveEffectiveHasMet(ctx);
  const knowsName = Boolean(ctx.knowsPlayerName);
  const knowsJob = Boolean(ctx.knowsPlayerJob);
  const knowsNeighbor = Boolean(ctx.knowsPlayerIsNeighbor);
  const memoryEvents = ctx.memoryEvents ?? [];

  if (clause.firstMeetingOnly && hasMet) return false;
  if (clause.requiresMetBefore && !hasMet) return false;
  if (clause.requiresKnowsName && !knowsName) return false;
  if (clause.requiresKnowsJob && !knowsJob) return false;
  if (clause.requiresKnowsIsNeighbor && !knowsNeighbor) return false;
  if (
    clause.requiresMemoryEvent &&
    !memoryEvents.includes(clause.requiresMemoryEvent)
  ) {
    return false;
  }
  if (clause.requiresNextDestination && !ctx.nextDestinationName) return false;
  if (!clause.voices.includes('any') && !clause.voices.includes(ctx.voice)) {
    return false;
  }
  if (clause.timeSlots && !clause.timeSlots.includes(ctx.timeSlot)) {
    return false;
  }
  if (clause.dayPhases && !clause.dayPhases.includes(dayPhase)) {
    return false;
  }
  if (clause.fridayOnly && !ctx.isFriday) {
    return false;
  }
  if (clause.moods && (!ctx.npcMood || !clause.moods.includes(ctx.npcMood))) {
    return false;
  }
  if (
    clause.locationCategories &&
    !clause.locationCategories.includes(locationCategory)
  ) {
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

/**
 * Anti-repetition weighted picker:
 * - Strictly prefers clauses NOT in `npcRecentClauseIds` (if fresh alternatives exist!)
 * - Applies recency decay to global `recentClauseIds`
 */
function weightedPick<T extends { id: string; weight: number }>(
  items: readonly T[],
  recentClauseIds: readonly string[],
  npcRecentClauseIds: readonly string[],
  seed: number,
  salt: string,
  extraWeight?: (item: T) => number
): T {
  // Hard anti-repetition filter when at least one non-recent clause is available for this NPC
  const lastFewNpc = npcRecentClauseIds.slice(-6);
  const freshItems = items.filter((item) => !lastFewNpc.includes(item.id));
  const pool = freshItems.length > 0 ? freshItems : items;

  const scored = pool.map((item) => {
    const base = item.weight + (extraWeight ? extraWeight(item) : 0);
    const npcPenalty = npcRecentClauseIds.includes(item.id) ? 0.04 : 1;
    const globalPenalty = recentClauseIds.includes(item.id) ? 0.28 : 1;
    return { item, w: Math.max(0.05, base * npcPenalty * globalPenalty) };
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
 * Tiny LLM-like 4-slot hierarchical discourse synthesizer:
 * Opening (Salutation) + Optional Bridge (Mood/Time/Location/Friday) + Core Topic + Closing (Parting Cadence)
 * with recursive `#slot#` & `[a|b|c]` lexical expansion and strict per-NPC anti-repetition.
 */
export function composeNpcUtterance(
  catalog: ComposerCatalog,
  ctx: ComposeContext
): ComposedUtterance {
  const hasMet = resolveEffectiveHasMet(ctx);
  const dayPhase = ctx.dayPhase ?? deriveDayPhase(ctx.minuteOfDay, ctx.timeSlot);
  const locationCategory =
    ctx.locationCategory ?? deriveLocationCategory(ctx.locationId);
  const npcRecent = ctx.npcRecentClauseIds ?? [];
  const lexicon = catalog.lexicon ?? {};

  // 1. Opening / Salutation
  const openingCandidates = catalog.openings.filter((o) =>
    matchesCommonFilters(o, ctx, dayPhase, locationCategory)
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
    npcRecent,
    ctx.seed,
    `open:${ctx.speakerId}:${ctx.day}:${dayPhase}:${ctx.seed}`,
    (o) => {
      let bonus = 0;
      if (!hasMet && o.firstMeetingOnly) bonus += 20;
      if (o.voices.includes(ctx.voice)) bonus += 5;
      if (o.moods && ctx.npcMood && o.moods.includes(ctx.npcMood)) bonus += 8;
      if (o.dayPhases && o.dayPhases.includes(dayPhase)) bonus += 7;
      if (
        o.locationCategories &&
        o.locationCategories.includes(locationCategory)
      ) {
        bonus += 7;
      }
      if (o.fridayOnly && ctx.isFriday) bonus += 10;
      if (o.minCrush && ctx.crushStage !== 'none') bonus += 6;
      return bonus;
    }
  );

  // 2. Optional Mood / Time / Location Bridge (for returning conversations; first meetings stay crisp & reserved)
  let bridge: BridgeClause | null = null;
  if (hasMet && catalog.bridges && catalog.bridges.length > 0) {
    const bridgeCandidates = catalog.bridges.filter((b) =>
      matchesCommonFilters(b, ctx, dayPhase, locationCategory)
    );
    const shouldIncludeBridge =
      bridgeCandidates.length > 0 &&
      (Boolean(ctx.isFriday) ||
        ctx.npcMood === 'tired' ||
        ctx.npcMood === 'busy_focused' ||
        deterministicHash(ctx.seed + 7, `bridge_roll:${ctx.speakerId}`) < 0.65);

    if (shouldIncludeBridge) {
      bridge = weightedPick(
        bridgeCandidates,
        ctx.recentClauseIds,
        npcRecent,
        ctx.seed + 11,
        `bridge:${ctx.speakerId}:${ctx.day}:${dayPhase}:${ctx.seed}`,
        (b) => {
          let bonus = 0;
          if (b.moods && ctx.npcMood && b.moods.includes(ctx.npcMood)) bonus += 9;
          if (b.fridayOnly && ctx.isFriday) bonus += 10;
          if (
            b.locationCategories &&
            b.locationCategories.includes(locationCategory)
          ) {
            bonus += 6;
          }
          if (b.dayPhases && b.dayPhases.includes(dayPhase)) bonus += 5;
          return bonus;
        }
      );
    }
  }

  // 3. Core Topic / Observation
  const coreCandidates = catalog.cores.filter((c) => {
    if (!matchesCommonFilters(c, ctx, dayPhase, locationCategory)) return false;
    if (c.topic === 'rumor') {
      if (!ctx.activeRumor) return false;
      if (!hasMet && ctx.preferredTopic !== 'rumor') return false;
    }
    if (c.topic === 'activity_remark' && !ctx.npcActivity) return false;
    if (c.topic === 'own_destination' && !ctx.nextDestinationName) return false;
    if (c.topic === 'memory_recall' && !hasMet) return false;
    if (
      c.topic === 'memory_first_met' &&
      (!hasMet || !ctx.firstMetLocationName)
    ) {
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
    npcRecent,
    ctx.seed + 17,
    `core:${ctx.speakerId}:${ctx.day}:${dayPhase}:${ctx.seed}`,
    (c) => {
      let bonus = 0;
      if (ctx.preferredTopic && c.topic === ctx.preferredTopic) bonus += 55;
      if (!hasMet && c.firstMeetingOnly) bonus += 18;
      if (c.voices.includes(ctx.voice)) bonus += 5;
      if (c.moods && ctx.npcMood && c.moods.includes(ctx.npcMood)) bonus += 7;
      if (c.dayPhases && c.dayPhases.includes(dayPhase)) bonus += 6;
      if (
        c.locationCategories &&
        c.locationCategories.includes(locationCategory)
      ) {
        bonus += 6;
      }
      if (c.fridayOnly && ctx.isFriday) bonus += 9;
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

  // 4. Closing / Parting Cadence
  const closingCandidates = catalog.closings.filter((cl) =>
    matchesCommonFilters(cl, ctx, dayPhase, locationCategory)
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
    npcRecent,
    ctx.seed + 31,
    `close:${ctx.speakerId}:${ctx.day}:${dayPhase}:${ctx.seed}`,
    (cl) => {
      let bonus = 0;
      if (!hasMet && cl.firstMeetingOnly) bonus += 15;
      if (cl.moods && ctx.npcMood && cl.moods.includes(ctx.npcMood)) bonus += 7;
      if (cl.dayPhases && cl.dayPhases.includes(dayPhase)) bonus += 5;
      if (
        cl.locationCategories &&
        cl.locationCategories.includes(locationCategory)
      ) {
        bonus += 6;
      }
      if (cl.fridayOnly && ctx.isFriday) bonus += 8;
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

  const renderSlot = (raw: BilingualText, slotSalt: string): BilingualText => {
    const expanded = expandGrammarText(raw, lexicon, ctx.seed, slotSalt);
    return interpolateComposerTokens(expanded, tokens);
  };

  const openText = renderSlot(opening.text, `lex_open:${ctx.speakerId}:${ctx.seed}`);
  const bridgeText = bridge
    ? renderSlot(bridge.text, `lex_bridge:${ctx.speakerId}:${ctx.seed}`)
    : null;
  const coreText = renderSlot(core.text, `lex_core:${ctx.speakerId}:${ctx.seed}`);
  const closeText = renderSlot(closing.text, `lex_close:${ctx.speakerId}:${ctx.seed}`);

  const arParts = [openText.ar, bridgeText?.ar, coreText.ar, closeText.ar].filter(
    Boolean
  );
  const enParts = [openText.en, bridgeText?.en, coreText.en, closeText.en].filter(
    Boolean
  );

  const fullText: BilingualText = {
    ar: arParts.join(' ').replace(/\s+/g, ' ').trim(),
    en: enParts.join(' ').replace(/\s+/g, ' ').trim(),
  };

  const expression: ExpressionId =
    core.expression ?? opening.expression ?? 'curious';

  const clauseIds = bridge
    ? [opening.id, bridge.id, core.id, closing.id]
    : [opening.id, core.id, closing.id];

  return {
    lineId: `composed_${ctx.speakerId}_${opening.id}_${core.id}_${ctx.seed}`,
    text: fullText,
    expression,
    clauseIds,
    topic: core.topic,
    rumorUsed: core.topic === 'rumor' ? (ctx.activeRumor ?? null) : null,
  };
}

/**
 * Generates an interactive memory follow-up utterance for a pending `NpcFollowUpHook`:
 * - Uses `politePrompt` for `stranger`/`recognized` tiers (1947 respectful check-in)
 * - Uses `deepPrompt` for `acquaintance+` tiers (warmer personal curiosity: "إيه اللي حصل معاك؟")
 * - Interpolates `{{address}}`, `{{subject}}`, `{{location}}` and expands `#lexicon#` tokens
 */
export function composeMemoryFollowUpUtterance(
  catalog: ComposerCatalog,
  hook: NpcFollowUpHook,
  ctx: Pick<
    ComposeContext,
    'speakerId' | 'speakerName' | 'address' | 'locationName' | 'socialTier' | 'seed'
  >
): ComposedMemoryFollowUp | null {
  const template = catalog.memoryFollowUpTemplates.find(
    (t) => t.kind === hook.kind
  );
  if (!template) return null;

  const minDeep = hook.minTierForDeepAsk ?? 'acquaintance';
  const isDeepVariant = isSocialTierAtLeast(ctx.socialTier, minDeep);
  const rawPrompt = isDeepVariant ? template.deepPrompt : template.politePrompt;

  const tokens: Record<string, BilingualText | undefined> = {
    address: ctx.address,
    speaker: ctx.speakerName,
    location: ctx.locationName,
    subject: hook.subjectLabel,
  };

  const lexicon = catalog.lexicon ?? {};
  const expandedPrompt = expandGrammarText(
    rawPrompt,
    lexicon,
    ctx.seed,
    `followup:${hook.id}`
  );
  const text = interpolateComposerTokens(expandedPrompt, tokens);

  const choices: ProactiveChoiceDef[] = template.choices.map((ch, idx) => ({
    ...ch,
    label: interpolateComposerTokens(
      expandGrammarText(ch.label, lexicon, ctx.seed + idx, `fchoice_lbl:${hook.id}`),
      tokens
    ),
    reply: interpolateComposerTokens(
      expandGrammarText(ch.reply, lexicon, ctx.seed + idx, `fchoice_rep:${hook.id}`),
      tokens
    ),
  }));

  return {
    lineId: `followup_${ctx.speakerId}_${hook.id}_${ctx.seed}`,
    hookId: hook.id,
    hookKind: hook.kind,
    text,
    expression: template.expression,
    isDeepVariant,
    choices,
  };
}

export function getProactiveTemplate(
  catalog: ComposerCatalog,
  reason:
    | 'shop_welcome'
    | 'memory_followup'
    | 'milestone_congrats'
    | 'rumor'
    | 'crush'
    | 'checkin'
): ProactiveTemplateDef | undefined {
  return catalog.proactiveTemplates.find((t) => t.reason === reason);
}
