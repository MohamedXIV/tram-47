import type { ActorEntity } from './cast';
import type { PropertyPortfolioState } from './propertyMarket';
import type { ActorRuleProfile, StatBreakdown } from './rules';
import {
  deriveCrushStage,
  deriveSocialTier,
  type CrushStage,
  type SocialTier,
} from './social';
import type { RelationshipRecord } from './types';

/**
 * Multi-Faceted Impression & Hidden Crush Engine (100% Internal — Never Shown as Raw UI Stats)
 *
 * Evaluates how a specific 1947 Cairo NPC quietly perceives the player across six axes:
 * 1. Educational credential & background
 * 2. Civil service grade & royal/social title
 * 3. Eloquence, culture & tact
 * 4. Grooming, haircut & tailored attire (Presence)
 * 5. Financial stability & property standing
 * 6. Personal history & etiquette (familiarity, trust, respect, affection)
 *
 * Output feeds strictly into dialogue phrasing, shy pauses, proactive walk-ups,
 * and PortraitMotionDirective body language.
 */

export interface NpcImpressionWeights {
  education: number;
  rankAndTitle: number;
  eloquenceAndTact: number;
  groomingAndAttire: number;
  wealthAndStanding: number;
  etiquetteAndHistory: number;
}

export type ImpressionTone =
  | 'reserved'
  | 'polite'
  | 'impressed'
  | 'warm'
  | 'shy_spark';

export interface EvaluatedNpcImpression {
  npcId: string;
  /** Weighted composite score (-20..100), internal only */
  totalScore: number;
  tone: ImpressionTone;
  dominantAxis: keyof NpcImpressionWeights;
  socialTier: SocialTier;
  hiddenCrushStage: CrushStage;
  axisScores: Record<keyof NpcImpressionWeights, number>;
}

const ARCHETYPE_DEFAULT_WEIGHTS: Record<
  ActorEntity['appearance']['archetype'],
  NpcImpressionWeights
> = {
  lady_modern: {
    education: 0.2,
    rankAndTitle: 0.12,
    eloquenceAndTact: 0.28,
    groomingAndAttire: 0.2,
    wealthAndStanding: 0.05,
    etiquetteAndHistory: 0.15,
  },
  lady_traditional: {
    education: 0.12,
    rankAndTitle: 0.2,
    eloquenceAndTact: 0.16,
    groomingAndAttire: 0.12,
    wealthAndStanding: 0.15,
    etiquetteAndHistory: 0.25,
  },
  effendi: {
    education: 0.22,
    rankAndTitle: 0.22,
    eloquenceAndTact: 0.2,
    groomingAndAttire: 0.14,
    wealthAndStanding: 0.1,
    etiquetteAndHistory: 0.12,
  },
  baladi: {
    education: 0.06,
    rankAndTitle: 0.08,
    eloquenceAndTact: 0.24,
    groomingAndAttire: 0.12,
    wealthAndStanding: 0.1,
    etiquetteAndHistory: 0.4,
  },
  worker: {
    education: 0.08,
    rankAndTitle: 0.1,
    eloquenceAndTact: 0.22,
    groomingAndAttire: 0.15,
    wealthAndStanding: 0.1,
    etiquetteAndHistory: 0.35,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function scoreEducation(credentialId: string): number {
  switch (credentialId) {
    case 'law_degree':
    case 'engineering_diploma':
    case 'azhar_alamiyya':
      return 78;
    case 'higher_diploma':
    case 'baccalaureate':
      return 58;
    case 'kafaah':
      return 38;
    default:
      return 25;
  }
}

function scoreRankAndTitle(titleId: string, civilGradeId: string): number {
  let score = 20;
  if (titleId === 'pasha') score += 65;
  else if (titleId === 'bey_1st') score += 50;
  else if (titleId === 'bey_2nd') score += 40;
  else if (titleId === 'effendi') score += 22;

  const gradeNum = Number(civilGradeId.replace(/\D/g, ''));
  if (Number.isFinite(gradeNum) && gradeNum > 0) {
    score += Math.max(0, (10 - gradeNum) * 4);
  }
  return clamp(score, 0, 100);
}

export interface EvaluateImpressionInput {
  actor: ActorEntity;
  relationship?: RelationshipRecord;
  playerProfile: ActorRuleProfile;
  resolvedAttributes: Record<string, StatBreakdown>;
  effectiveTitleId: string;
  piasters: number;
  propertyPortfolio: PropertyPortfolioState;
  currentBarberId: string | null;
  ownedWardrobeCount: number;
  romanceEligible?: boolean;
}

export function evaluateNpcImpression(
  input: EvaluateImpressionInput
): EvaluatedNpcImpression {
  const weights =
    input.actor.impressionWeights ??
    ARCHETYPE_DEFAULT_WEIGHTS[input.actor.appearance.archetype] ??
    ARCHETYPE_DEFAULT_WEIGHTS.effendi;

  const eloquenceVal = input.resolvedAttributes.eloquence?.final ?? 3;
  const presenceVal = input.resolvedAttributes.presence?.final ?? 3;
  const intellectVal = input.resolvedAttributes.intellect?.final ?? 3;

  const education = clamp(
    scoreEducation(input.playerProfile.credentialId) + (intellectVal - 3) * 5,
    0,
    100
  );

  const rankAndTitle = scoreRankAndTitle(
    input.effectiveTitleId,
    input.playerProfile.civilGradeId
  );

  const hasBluntFlaw = input.playerProfile.traits.includes('blunt');
  const hasPoliteTrait =
    input.playerProfile.traits.includes('tactful') ||
    input.playerProfile.traits.includes('silver_tongue') ||
    input.playerProfile.traits.includes('cosmopolitan');
  const eloquenceAndTact = clamp(
    eloquenceVal * 12 + (hasPoliteTrait ? 16 : 0) - (hasBluntFlaw ? 14 : 0),
    0,
    100
  );

  const groomingBonus = input.currentBarberId ? 18 : 0;
  const wardrobeBonus = Math.min(24, input.ownedWardrobeCount * 6);
  const groomingAndAttire = clamp(
    presenceVal * 11 + groomingBonus + wardrobeBonus,
    0,
    100
  );

  const ownedUnits = input.propertyPortfolio.holdings.filter(
    (h) => h.tenure === 'owned'
  ).length;
  const wealthAndStanding = clamp(
    Math.min(50, Math.floor(input.piasters / 120)) + ownedUnits * 22,
    0,
    100
  );

  const rel = input.relationship;
  const etiquetteAndHistory = rel
    ? clamp(
        rel.familiarity * 0.4 +
          Math.max(0, rel.respect) * 0.45 +
          Math.max(0, rel.trust) * 0.45 +
          Math.max(0, rel.affection) * 0.35 -
          Math.max(0, -rel.respect) * 0.8,
        -20,
        100
      )
    : 15;

  const axisScores: Record<keyof NpcImpressionWeights, number> = {
    education,
    rankAndTitle,
    eloquenceAndTact,
    groomingAndAttire,
    wealthAndStanding,
    etiquetteAndHistory,
  };

  const totalScore = Math.round(
    education * weights.education +
      rankAndTitle * weights.rankAndTitle +
      eloquenceAndTact * weights.eloquenceAndTact +
      groomingAndAttire * weights.groomingAndAttire +
      wealthAndStanding * weights.wealthAndStanding +
      etiquetteAndHistory * weights.etiquetteAndHistory
  );

  let dominantAxis: keyof NpcImpressionWeights = 'etiquetteAndHistory';
  let bestWeighted = -Infinity;
  (Object.keys(axisScores) as (keyof NpcImpressionWeights)[]).forEach((axis) => {
    const weighted = axisScores[axis] * weights[axis];
    if (weighted > bestWeighted) {
      bestWeighted = weighted;
      dominantAxis = axis;
    }
  });

  const isRomanceOpen =
    input.romanceEligible ?? Boolean(input.actor.romanceEligible);
  const effectiveRel = rel ?? {
    fromId: input.actor.id,
    toId: 'player',
    familiarity: 0,
    affection: 0,
    trust: 0,
    respect: 0,
    tags: [],
  };
  const socialTier: SocialTier = deriveSocialTier(effectiveRel);
  const baseCrush = deriveCrushStage(effectiveRel, isRomanceOpen);

  // Subtle organic spark: high grooming + eloquence + genuine warmth can gently kindle
  // an unspoken 'noticed' crush in romance-eligible NPCs even before explicit romance tags.
  let hiddenCrushStage: CrushStage = isRomanceOpen ? baseCrush : 'none';
  if (
    isRomanceOpen &&
    hiddenCrushStage === 'none' &&
    totalScore >= 54 &&
    (rel?.familiarity ?? 0) >= 12 &&
    (rel?.affection ?? 0) >= 8
  ) {
    hiddenCrushStage = 'noticed';
  }

  let tone: ImpressionTone = 'polite';
  if (hiddenCrushStage !== 'none') {
    tone = 'shy_spark';
  } else if (totalScore >= 60) {
    tone = 'warm';
  } else if (totalScore >= 42) {
    tone = 'impressed';
  } else if (totalScore < 20) {
    tone = 'reserved';
  }

  return {
    npcId: input.actor.id,
    totalScore,
    tone,
    dominantAxis,
    socialTier,
    hiddenCrushStage,
    axisScores,
  };
}
