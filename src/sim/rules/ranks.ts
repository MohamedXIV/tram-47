import { getCivilGradeById, getSocialTitleById } from './registry';
import { evaluateTrigger } from './triggers';
import type {
  AppearanceUnlockDefinition,
  CivilGradeDefinition,
  RuleEvaluationContext,
  RulePack,
  SocialTitleDefinition,
} from './types';

/**
 * Derives the actor's currently active SocialTitle:
 * - If the actor holds an explicitly conferred royal decree title (e.g. bey_2nd, bey_1st, pasha),
 *   that title is preserved if its rankOrder outranks any derived title.
 * - Otherwise, evaluates all `derived` titles (e.g. effendi) in descending rankOrder.
 */
export function deriveEffectiveSocialTitle(
  ctx: RuleEvaluationContext,
  pack: RulePack,
): SocialTitleDefinition {
  const granted = ctx.profile.grantedRoyalTitleId
    ? getSocialTitleById(pack, ctx.profile.grantedRoyalTitleId)
    : undefined;

  const derivedCandidates = pack.socialTitles
    .filter((t) => t.acquisitionMode === 'derived')
    .sort((a, b) => b.rankOrder - a.rankOrder);

  let highestDerived: SocialTitleDefinition | undefined;
  for (const candidate of derivedCandidates) {
    if (
      !candidate.eligibilityTrigger ||
      evaluateTrigger(candidate.eligibilityTrigger, ctx, pack, {
        effectiveTitleId: granted?.id ?? 'none',
      })
    ) {
      highestDerived = candidate;
      break;
    }
  }

  if (granted && (!highestDerived || granted.rankOrder >= highestDerived.rankOrder)) {
    return granted;
  }
  return highestDerived ?? pack.socialTitles[0];
}

/**
 * Lists all higher royal_decree titles (e.g. Bey 2nd Class, Bey 1st Class, Pasha)
 * that the actor currently qualifies for under either the Civil Service salary path
 * or the Notable (Property + Philanthropy) path.
 */
export function listEligibleRoyalTitles(
  ctx: RuleEvaluationContext,
  pack: RulePack,
): SocialTitleDefinition[] {
  const currentTitle = deriveEffectiveSocialTitle(ctx, pack);

  return pack.socialTitles
    .filter((t) => t.acquisitionMode === 'royal_decree' && t.rankOrder > currentTitle.rankOrder)
    .filter((t) =>
      t.eligibilityTrigger
        ? evaluateTrigger(t.eligibilityTrigger, ctx, pack, {
            effectiveTitleId: currentTitle.id,
          })
        : true,
    )
    .sort((a, b) => a.rankOrder - b.rankOrder);
}

/**
 * Lists all higher civil service grades the actor currently qualifies to be promoted into,
 * respecting both stat requirements and coupled social title gates (e.g. Bey required for Grade 1).
 */
export function listEligiblePromotions(
  ctx: RuleEvaluationContext,
  pack: RulePack,
): CivilGradeDefinition[] {
  const currentGrade = getCivilGradeById(pack, ctx.profile.civilGradeId);
  const currentOrder = currentGrade?.rankOrder ?? 0;
  const effectiveTitle = deriveEffectiveSocialTitle(ctx, pack);

  return pack.civilGrades
    .filter((g) => g.rankOrder > currentOrder)
    .filter((g) =>
      g.promotionTrigger
        ? evaluateTrigger(g.promotionTrigger, ctx, pack, {
            effectiveTitleId: effectiveTitle.id,
          })
        : true,
    )
    .sort((a, b) => a.rankOrder - b.rankOrder);
}

/**
 * Returns all Modular Paper-Doll appearance elements unlocked for this actor
 * (evaluated purely via each element's declarative unlockTrigger).
 */
export function evaluateAppearanceUnlocks(
  ctx: RuleEvaluationContext,
  pack: RulePack,
): AppearanceUnlockDefinition[] {
  const effectiveTitle = deriveEffectiveSocialTitle(ctx, pack);

  return pack.appearanceUnlocks.filter((item) =>
    evaluateTrigger(item.unlockTrigger, ctx, pack, {
      effectiveTitleId: effectiveTitle.id,
    }),
  );
}
