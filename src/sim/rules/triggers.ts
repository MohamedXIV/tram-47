import {
  collectActorModifiers,
  collectActorTags,
  resolveStatWithBreakdown,
} from './modifiers';
import { getCivilGradeById, getSocialTitleById } from './registry';
import type { RuleEvaluationContext, RulePack, TriggerNode } from './types';

export interface TriggerEvaluationOptions {
  /** Override effective social title ID to prevent circular recursion when deriving titles. */
  effectiveTitleId?: string;
}

export interface TriggerCheckDetail {
  passed: boolean;
  trigger: TriggerNode;
}

/**
 * Evaluates a declarative TriggerNode against an actor & world context.
 * Used uniformly across civil promotions, royal title eligibility, appearance unlocks,
 * and future storylet/dialogue gating.
 */
export function evaluateTrigger(
  trigger: TriggerNode,
  ctx: RuleEvaluationContext,
  pack: RulePack,
  options?: TriggerEvaluationOptions,
): boolean {
  if ('all' in trigger) {
    return trigger.all.every((child) => evaluateTrigger(child, ctx, pack, options));
  }
  if ('any' in trigger) {
    return trigger.any.some((child) => evaluateTrigger(child, ctx, pack, options));
  }
  if ('not' in trigger) {
    return !evaluateTrigger(trigger.not, ctx, pack, options);
  }
  if ('statGte' in trigger) {
    const [statId, threshold] = trigger.statGte;
    const modifiers = collectActorModifiers(ctx.profile, pack, options?.effectiveTitleId);
    const base =
      ctx.profile.baseAttributes[statId] ?? pack.creationConfig.baseAttributeValue;
    const resolved = resolveStatWithBreakdown(statId, base, modifiers);
    return resolved.final >= threshold;
  }
  if ('statLte' in trigger) {
    const [statId, threshold] = trigger.statLte;
    const modifiers = collectActorModifiers(ctx.profile, pack, options?.effectiveTitleId);
    const base =
      ctx.profile.baseAttributes[statId] ?? pack.creationConfig.baseAttributeValue;
    const resolved = resolveStatWithBreakdown(statId, base, modifiers);
    return resolved.final <= threshold;
  }
  if ('hasTrait' in trigger) {
    return ctx.profile.traits.includes(trigger.hasTrait);
  }
  if ('notTrait' in trigger) {
    return !ctx.profile.traits.includes(trigger.notTrait);
  }
  if ('hasCredential' in trigger) {
    return ctx.profile.credentialId === trigger.hasCredential;
  }
  if ('hasTag' in trigger) {
    const tags = collectActorTags(ctx.profile, pack);
    return tags.has(trigger.hasTag);
  }
  if ('annualSalaryGte' in trigger) {
    return ctx.profile.annualSalary >= trigger.annualSalaryGte;
  }
  if ('moneyGte' in trigger) {
    return ctx.money >= trigger.moneyGte;
  }
  if ('ownedUnitsGte' in trigger) {
    return ctx.ownedUnitCount >= trigger.ownedUnitsGte;
  }
  if ('philanthropyGte' in trigger) {
    return ctx.profile.philanthropyTotal >= trigger.philanthropyGte;
  }
  if ('civilGradeAtLeast' in trigger) {
    const current = getCivilGradeById(pack, ctx.profile.civilGradeId);
    const required = getCivilGradeById(pack, trigger.civilGradeAtLeast);
    if (!current || !required) return false;
    return current.rankOrder >= required.rankOrder;
  }
  if ('socialTitleAtLeast' in trigger) {
    const currentTitleId =
      options?.effectiveTitleId ?? ctx.profile.grantedRoyalTitleId ?? 'none';
    const current = getSocialTitleById(pack, currentTitleId);
    const required = getSocialTitleById(pack, trigger.socialTitleAtLeast);
    if (!current || !required) return false;
    return current.rankOrder >= required.rankOrder;
  }
  if ('knowsPlace' in trigger) {
    return ctx.knownPlaces?.has(trigger.knowsPlace) ?? false;
  }
  return false;
}

/**
 * Evaluates each top-level branch of a trigger so UI panels can show met vs unmet requirements.
 */
export function explainTrigger(
  trigger: TriggerNode,
  ctx: RuleEvaluationContext,
  pack: RulePack,
  options?: TriggerEvaluationOptions,
): TriggerCheckDetail[] {
  if ('all' in trigger) {
    return trigger.all.map((child) => ({
      passed: evaluateTrigger(child, ctx, pack, options),
      trigger: child,
    }));
  }
  if ('any' in trigger) {
    return trigger.any.map((child) => ({
      passed: evaluateTrigger(child, ctx, pack, options),
      trigger: child,
    }));
  }
  return [
    {
      passed: evaluateTrigger(trigger, ctx, pack, options),
      trigger,
    },
  ];
}
