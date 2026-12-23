import { adjustRelationship, getRelationship } from './ledgers';
import type { BilingualText, RelationshipRecord } from './types';

/**
 * D-15: Slow-Burn Social Progression & T-31 Slow-Burn Crush Derivation
 *
 * Eliminates Day-1 dropped boundaries and instant intimacy:
 * - SocialTier and CrushStage are strictly derived from stored RelationshipRecord (Store Truth; Derive Semantics).
 * - Daily impression caps prevent spamming conversations to speedrun friendship or romance.
 * - Early tiers (stranger / recognized) enforce polite 1947 Cairo formal distance.
 */

export type SocialTier =
  | 'stranger'
  | 'recognized'
  | 'acquaintance'
  | 'neighbor_or_colleague'
  | 'confidant';

export type SocialRegister =
  | 'formal_distant'
  | 'polite_nod'
  | 'warm_courteous'
  | 'hospitable'
  | 'intimate_trusted';

export type CrushStage =
  | 'none'
  | 'noticed'
  | 'fond'
  | 'smitten'
  | 'mutual_spark';

export const CRUSH_STAGE_ORDER: Record<CrushStage, number> = {
  none: 0,
  noticed: 1,
  fond: 2,
  smitten: 3,
  mutual_spark: 4,
};

export interface CrushStageMeta {
  stage: CrushStage;
  label: BilingualText;
  toneHint: BilingualText;
}

export const CRUSH_STAGE_META: Record<CrushStage, CrushStageMeta> = {
  none: {
    stage: 'none',
    label: { ar: 'عادي', en: 'Platonic' },
    toneHint: {
      ar: 'مودة جيران ومعارف طبيعية.',
      en: 'Natural neighborhood camaraderie.',
    },
  },
  noticed: {
    stage: 'noticed',
    label: { ar: 'لفتة دافئة', en: 'Warm Notice' },
    toneHint: {
      ar: 'ابتسامة خفيفة واهتمام ملحوظ بعد أيام من اللقاءات.',
      en: 'Subtle warmth and lingering attention after several days.',
    },
  },
  fond: {
    stage: 'fond',
    label: { ar: 'مودة خاصة', en: 'Growing Fondness' },
    toneHint: {
      ar: 'إعجاب صريح ومهذب ينتظر صدفة اللقاء في شوارع القاهرة.',
      en: 'Quiet, genuine fondness hoping to cross paths again.',
    },
  },
  smitten: {
    stage: 'smitten',
    label: { ar: 'إعجاب عميق', en: 'Smitten' },
    toneHint: {
      ar: 'مشاعر واضحة وودّ خاص يتجاوز المجاملة اليومية.',
      en: 'Unmistakable warmth that goes well beyond everyday courtesy.',
    },
  },
  mutual_spark: {
    stage: 'mutual_spark',
    label: { ar: 'شرارة متبادلة', en: 'Mutual Spark' },
    toneHint: {
      ar: 'تجاوب دافئ ومتبادل بينكما بصدق ولطف.',
      en: 'A reciprocated, heartfelt spark shared between you.',
    },
  },
};

/**
 * Pure slow-burn derivation of CrushStage.
 * Strictly gated by `romanceEligible` (from cairo_cast.json) and multi-day earned stats.
 * Impossible on Day 1 due to DAILY_SOCIAL_CAPS (max +8 familiarity, +6 affection/day).
 */
export function deriveCrushStage(
  record: RelationshipRecord,
  romanceEligible: boolean
): CrushStage {
  if (!romanceEligible) return 'none';
  if (
    record.familiarity >= 80 &&
    record.affection >= 55 &&
    record.trust >= 38 &&
    record.tags.includes('warm_spark')
  ) {
    return 'mutual_spark';
  }
  if (
    record.familiarity >= 70 &&
    record.affection >= 42 &&
    record.trust >= 28
  ) {
    return 'smitten';
  }
  if (
    record.familiarity >= 48 &&
    record.affection >= 26 &&
    record.trust >= 15
  ) {
    return 'fond';
  }
  if (record.familiarity >= 25 && record.affection >= 12) {
    return 'noticed';
  }
  return 'none';
}

export function isCrushStageAtLeast(
  current: CrushStage,
  minimum: CrushStage
): boolean {
  return CRUSH_STAGE_ORDER[current] >= CRUSH_STAGE_ORDER[minimum];
}

export interface DailySocialGainEntry {
  day: number;
  npcId: string;
  familiarityGained: number;
  affectionGained: number;
  trustGained: number;
  respectGained: number;
  interactionsCount: number;
}

export const DAILY_SOCIAL_CAPS = {
  familiarity: 8,
  affection: 6,
  trust: 6,
  respect: 6,
} as const;

export const SOCIAL_TIER_ORDER: Record<SocialTier, number> = {
  stranger: 0,
  recognized: 1,
  acquaintance: 2,
  neighbor_or_colleague: 3,
  confidant: 4,
};

export interface SocialTierMeta {
  tier: SocialTier;
  register: SocialRegister;
  label: BilingualText;
  toneGuidance: BilingualText;
  /** Maximum affection gain allowed from a single interaction at this tier. */
  perInteractionAffectionCap: number;
}

export const SOCIAL_TIER_META: Record<SocialTier, SocialTierMeta> = {
  stranger: {
    tier: 'stranger',
    register: 'formal_distant',
    label: { ar: 'غريب', en: 'Stranger' },
    toneGuidance: {
      ar: 'مجاملة قاهرية رسمية ومسافة مهذبة (يا أفندي / حضرتك) دون تطفل.',
      en: 'Polite 1947 Cairo formality and respectful distance; no instant familiarity.',
    },
    perInteractionAffectionCap: 2,
  },
  recognized: {
    tier: 'recognized',
    register: 'polite_nod',
    label: { ar: 'وجه مألوف', en: 'Recognized Face' },
    toneGuidance: {
      ar: 'تحية عابرة ولطف مهذب لمن تراه في الشارع أو الترام كل يوم.',
      en: 'A polite nod and brief pleasantries for a familiar neighborhood face.',
    },
    perInteractionAffectionCap: 3,
  },
  acquaintance: {
    tier: 'acquaintance',
    register: 'warm_courteous',
    label: { ar: 'معرفة', en: 'Acquaintance' },
    toneGuidance: {
      ar: 'ود متدرج وأخبار يومية ونصائح عملية من أهل الحي.',
      en: 'Steady warmth, neighborhood news, and practical local tips.',
    },
    perInteractionAffectionCap: 4,
  },
  neighbor_or_colleague: {
    tier: 'neighbor_or_colleague',
    register: 'hospitable',
    label: { ar: 'جار / زميل قريب', en: 'Neighbor / Colleague' },
    toneGuidance: {
      ar: 'عشرة حقيقية وعزومة شاي وحديث صريح عن شؤون الحياة.',
      en: 'Genuine hospitality, shared tea, and candid everyday conversation.',
    },
    perInteractionAffectionCap: 5,
  },
  confidant: {
    tier: 'confidant',
    register: 'intimate_trusted',
    label: { ar: 'صديق مقرب', en: 'Confidant' },
    toneGuidance: {
      ar: 'ثقة عميقة ورفع تكليف حقيقي بعد أيام وأسابيع من المواقف.',
      en: 'Deep earned trust and unguarded personal conversation.',
    },
    perInteractionAffectionCap: 6,
  },
};

/**
 * Pure derivation of SocialTier from stored RelationshipRecord.
 */
export function deriveSocialTier(record: RelationshipRecord): SocialTier {
  if (
    record.familiarity >= 85 &&
    record.trust >= 50 &&
    record.affection >= 35
  ) {
    return 'confidant';
  }
  if (record.familiarity >= 60 && record.trust >= 25) {
    return 'neighbor_or_colleague';
  }
  if (record.familiarity >= 35 && record.trust >= 10) {
    return 'acquaintance';
  }
  if (record.familiarity >= 15) {
    return 'recognized';
  }
  return 'stranger';
}

export function isSocialTierAtLeast(
  current: SocialTier,
  minimum: SocialTier
): boolean {
  return SOCIAL_TIER_ORDER[current] >= SOCIAL_TIER_ORDER[minimum];
}

export interface SlowBurnInteractionInput {
  day: number;
  npcId: string;
  requestedFamiliarity?: number;
  requestedAffection?: number;
  requestedTrust?: number;
  requestedRespect?: number;
  addTag?: string;
}

export interface SlowBurnInteractionResult {
  relationships: RelationshipRecord[];
  dailySocialGains: DailySocialGainEntry[];
  appliedDeltas: {
    familiarity: number;
    affection: number;
    trust: number;
    respect: number;
  };
  tierBefore: SocialTier;
  tierAfter: SocialTier;
  cappedByDailyLimit: boolean;
}

function capPositiveDelta(
  requested: number,
  alreadyGainedToday: number,
  dailyCap: number,
  perInteractionCap?: number
): { applied: number; capped: boolean } {
  if (requested <= 0) {
    // Negative consequences (breach of trust/rudeness) are never capped upward.
    return { applied: requested, capped: false };
  }
  const interactionBounded =
    perInteractionCap !== undefined
      ? Math.min(requested, perInteractionCap)
      : requested;
  const remaining = Math.max(0, dailyCap - alreadyGainedToday);
  const applied = Math.min(interactionBounded, remaining);
  return {
    applied,
    capped: applied < requested,
  };
}

/**
 * Applies a player-NPC social interaction respecting:
 * 1. Current SocialTier's polite-distance affection ceiling
 * 2. Per-day impression caps (no Day-1 friendship speedrunning)
 * 3. Mutual familiarity progression
 */
export function applySlowBurnInteraction(
  relationships: readonly RelationshipRecord[],
  dailySocialGains: readonly DailySocialGainEntry[],
  input: SlowBurnInteractionInput
): SlowBurnInteractionResult {
  const existingRel = getRelationship(relationships, input.npcId, 'player');
  const tierBefore = deriveSocialTier(existingRel);
  const tierMeta = SOCIAL_TIER_META[tierBefore];

  const todayIdx = dailySocialGains.findIndex(
    (entry) => entry.day === input.day && entry.npcId === input.npcId
  );
  const todayEntry: DailySocialGainEntry =
    todayIdx >= 0
      ? dailySocialGains[todayIdx]
      : {
          day: input.day,
          npcId: input.npcId,
          familiarityGained: 0,
          affectionGained: 0,
          trustGained: 0,
          respectGained: 0,
          interactionsCount: 0,
        };

  const fam = capPositiveDelta(
    input.requestedFamiliarity ?? 4,
    todayEntry.familiarityGained,
    DAILY_SOCIAL_CAPS.familiarity
  );
  const aff = capPositiveDelta(
    input.requestedAffection ?? 2,
    todayEntry.affectionGained,
    DAILY_SOCIAL_CAPS.affection,
    tierMeta.perInteractionAffectionCap
  );
  const tru = capPositiveDelta(
    input.requestedTrust ?? 2,
    todayEntry.trustGained,
    DAILY_SOCIAL_CAPS.trust
  );
  const res = capPositiveDelta(
    input.requestedRespect ?? 1,
    todayEntry.respectGained,
    DAILY_SOCIAL_CAPS.respect
  );

  const nextRelationships = adjustRelationship(relationships, {
    fromId: input.npcId,
    toId: 'player',
    familiarityDelta: fam.applied,
    affectionDelta: aff.applied,
    trustDelta: tru.applied,
    respectDelta: res.applied,
    addTag: input.addTag,
  });

  const updatedRel = getRelationship(nextRelationships, input.npcId, 'player');
  const tierAfter = deriveSocialTier(updatedRel);

  const updatedToday: DailySocialGainEntry = {
    day: input.day,
    npcId: input.npcId,
    familiarityGained: todayEntry.familiarityGained + Math.max(0, fam.applied),
    affectionGained: todayEntry.affectionGained + Math.max(0, aff.applied),
    trustGained: todayEntry.trustGained + Math.max(0, tru.applied),
    respectGained: todayEntry.respectGained + Math.max(0, res.applied),
    interactionsCount: todayEntry.interactionsCount + 1,
  };

  // Keep only the most recent 14 days of daily social caps to prevent unbounded growth.
  const pruned = dailySocialGains.filter(
    (entry) =>
      entry.day >= input.day - 14 &&
      !(entry.day === input.day && entry.npcId === input.npcId)
  );
  const nextDailyGains = [...pruned, updatedToday];

  return {
    relationships: nextRelationships,
    dailySocialGains: nextDailyGains,
    appliedDeltas: {
      familiarity: fam.applied,
      affection: aff.applied,
      trust: tru.applied,
      respect: res.applied,
    },
    tierBefore,
    tierAfter,
    cappedByDailyLimit: fam.capped || aff.capped || tru.capped || res.capped,
  };
}
