import type { KnowledgeEntry } from '../knowledge';
import type { PropertyPortfolioState } from '../propertyMarket';
import type { OfficeShiftSummary } from '../types';
import {
  collectActorModifiers,
  resolveStatWithBreakdown,
} from './modifiers';
import { deriveEffectiveSocialTitle } from './ranks';
import { DEFAULT_CAIRO_1947_RULE_PACK } from './registry';
import type {
  ActorRuleProfile,
  RuleEvaluationContext,
  RulePack,
} from './types';

export interface OfficeShiftRuleBonus {
  extraPiasters: number;
  effectiveTotalPiasters: number;
  officeEfficiency: number;
  intellectBonusPiasters: number;
}

export interface SocialRuleBonus {
  familiarityDeltaBonus: number;
  respectDeltaBonus: number;
  dailyCapBonus: number;
}

export interface PropertyStewardshipAdjustment {
  adjustedNetWeeklyDelta: number;
  stewardshipDeltaPiasters: number;
  expenseMultiplier: number;
}

/**
 * Builds a RuleEvaluationContext from live SimulationState fields
 * (converting piasters -> EGP, counting owned units, and extracting known places).
 */
export function buildPlayerRuleContext(params: {
  profile: ActorRuleProfile;
  piasters: number;
  propertyPortfolio: PropertyPortfolioState;
  knowledgeLedger?: readonly KnowledgeEntry[];
}): RuleEvaluationContext {
  const ownedUnitCount = params.propertyPortfolio.holdings.filter(
    (h) => h.tenure === 'owned',
  ).length;

  const knownPlaces = new Set<string>();
  if (params.knowledgeLedger) {
    for (const entry of params.knowledgeLedger) {
      if (entry.knowerId === 'player' && entry.factKind === 'place') {
        knownPlaces.add(entry.subjectId);
      }
    }
  }

  return {
    profile: params.profile,
    money: Math.round((params.piasters / 100) * 100) / 100,
    ownedUnitCount,
    knownPlaces,
  };
}

/**
 * Derives office shift pay adjustments from the actor's resolved Intellect
 * and declarative `office_efficiency` modifiers (e.g. meticulous_clerk x1.15).
 * Neutral base profile (intellect <= 3, office_efficiency === 1) yields 0 extra piasters.
 */
export function deriveOfficeShiftBonus(
  summary: OfficeShiftSummary,
  profile: ActorRuleProfile,
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
  effectiveTitleId?: string,
): OfficeShiftRuleBonus {
  const modifiers = collectActorModifiers(profile, pack, effectiveTitleId);
  const intellectBase =
    profile.baseAttributes.intellect ?? pack.creationConfig.baseAttributeValue;
  const intellect = resolveStatWithBreakdown('intellect', intellectBase, modifiers);
  const efficiency = resolveStatWithBreakdown('office_efficiency', 1, modifiers);

  const intellectBonusPiasters = Math.max(0, Math.floor(intellect.final - 3)) * 4;
  const accuracyAndIntellect =
    summary.accuracyBonusPiasters + intellectBonusPiasters;
  const efficiencyExtra = Math.round(
    accuracyAndIntellect * Math.max(0, efficiency.final - 1),
  );
  const extraPiasters = intellectBonusPiasters + efficiencyExtra;

  return {
    extraPiasters,
    effectiveTotalPiasters: summary.totalEarnedPiasters + extraPiasters,
    officeEfficiency: efficiency.final,
    intellectBonusPiasters,
  };
}

/**
 * Derives gentle social interaction bonuses from resolved Eloquence, Presence,
 * and `social_daily_cap_bonus` modifiers while preserving D-15 Slow-Burn pacing.
 */
export function deriveSocialInteractionBonus(
  profile: ActorRuleProfile,
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
  effectiveTitleId?: string,
): SocialRuleBonus {
  const modifiers = collectActorModifiers(profile, pack, effectiveTitleId);
  const eloquenceBase =
    profile.baseAttributes.eloquence ?? pack.creationConfig.baseAttributeValue;
  const presenceBase =
    profile.baseAttributes.presence ?? pack.creationConfig.baseAttributeValue;

  const eloquence = resolveStatWithBreakdown('eloquence', eloquenceBase, modifiers);
  const presence = resolveStatWithBreakdown('presence', presenceBase, modifiers);
  const dailyCapMod = resolveStatWithBreakdown('social_daily_cap_bonus', 0, modifiers);

  const familiarityDeltaBonus =
    eloquence.final >= 5 ? 1 : eloquence.final <= 2 ? -1 : 0;
  const respectDeltaBonus = presence.final >= 5 ? 1 : 0;
  const dailyCapBonus = Math.max(0, Math.floor(dailyCapMod.final));

  return {
    familiarityDeltaBonus,
    respectDeltaBonus,
    dailyCapBonus,
  };
}

/**
 * Derives weekly property/upkeep adjustment from resolved Stewardship and
 * `weekly_expense_multiplier` (e.g. Spendthrift increases weekly outflow by 20%,
 * high Stewardship >= 5 trims expenses or boosts net passive sublet income by 5% per point above 4, max 20%).
 */
export function derivePropertyStewardshipAdjustment(
  netWeeklyDeltaPiasters: number,
  profile: ActorRuleProfile,
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
  effectiveTitleId?: string,
): PropertyStewardshipAdjustment {
  const modifiers = collectActorModifiers(profile, pack, effectiveTitleId);
  const stewardshipBase =
    profile.baseAttributes.stewardship ?? pack.creationConfig.baseAttributeValue;

  const stewardship = resolveStatWithBreakdown(
    'stewardship',
    stewardshipBase,
    modifiers,
  );
  const expenseMult = resolveStatWithBreakdown(
    'weekly_expense_multiplier',
    1,
    modifiers,
  );

  const stewardshipSteps = Math.max(0, Math.min(4, Math.floor(stewardship.final - 4)));
  const stewardshipRate = stewardshipSteps * 0.05;

  let adjusted = netWeeklyDeltaPiasters;
  if (netWeeklyDeltaPiasters < 0) {
    // Outgoing rent/upkeep: Spendthrift raises cost; high Stewardship reduces cost.
    const cost = Math.abs(netWeeklyDeltaPiasters);
    const adjustedCost = Math.max(
      1,
      Math.round(cost * expenseMult.final * (1 - stewardshipRate)),
    );
    adjusted = -adjustedCost;
  } else if (netWeeklyDeltaPiasters > 0 && stewardshipRate > 0) {
    // Positive passive sublet/commercial income: high Stewardship improves collection/margins.
    adjusted = Math.round(netWeeklyDeltaPiasters * (1 + stewardshipRate));
  }

  return {
    adjustedNetWeeklyDelta: adjusted,
    stewardshipDeltaPiasters: adjusted - netWeeklyDeltaPiasters,
    expenseMultiplier: expenseMult.final,
  };
}

/**
 * Convenience helper to derive the player's effective SocialTitle directly from live store fields.
 */
export function derivePlayerSocialTitle(params: {
  profile: ActorRuleProfile;
  piasters: number;
  propertyPortfolio: PropertyPortfolioState;
  knowledgeLedger?: readonly KnowledgeEntry[];
  pack?: RulePack;
}) {
  const pack = params.pack ?? DEFAULT_CAIRO_1947_RULE_PACK;
  const ctx = buildPlayerRuleContext(params);
  return deriveEffectiveSocialTitle(ctx, pack);
}
