import {
  getCapitalTierById,
  getCivilGradeById,
  getCredentialById,
  getSocialTitleById,
  getTraitById,
} from './registry';
import type {
  ActiveModifier,
  ActorRuleProfile,
  RulePack,
  StatBreakdown,
  StatContribution,
} from './types';

/**
 * Collects all active modifiers on an actor from every composed source:
 * credential, capital tier, traits, civil grade, effective social title, and temporary modifiers.
 */
export function collectActorModifiers(
  profile: ActorRuleProfile,
  pack: RulePack,
  effectiveTitleId?: string,
): ActiveModifier[] {
  const collected: ActiveModifier[] = [];

  const credential = getCredentialById(pack, profile.credentialId);
  if (credential) {
    for (const m of credential.modifiers) {
      collected.push({
        ...m,
        sourceId: `credential:${credential.id}`,
        sourceLabel: credential.label,
      });
    }
  }

  if (profile.capitalTierId) {
    const capital = getCapitalTierById(pack, profile.capitalTierId);
    if (capital) {
      for (const m of capital.modifiers) {
        collected.push({
          ...m,
          sourceId: `capital:${capital.id}`,
          sourceLabel: capital.label,
        });
      }
    }
  }

  for (const traitId of profile.traits) {
    const trait = getTraitById(pack, traitId);
    if (!trait) continue;
    for (const m of trait.modifiers) {
      collected.push({
        ...m,
        sourceId: `trait:${trait.id}`,
        sourceLabel: trait.label,
      });
    }
  }

  const grade = getCivilGradeById(pack, profile.civilGradeId);
  if (grade) {
    for (const m of grade.modifiers) {
      collected.push({
        ...m,
        sourceId: `grade:${grade.id}`,
        sourceLabel: grade.label,
      });
    }
  }

  const titleId = effectiveTitleId ?? profile.grantedRoyalTitleId;
  if (titleId) {
    const title = getSocialTitleById(pack, titleId);
    if (title) {
      for (const m of title.modifiers) {
        collected.push({
          ...m,
          sourceId: `title:${title.id}`,
          sourceLabel: title.label,
        });
      }
    }
  }

  if (profile.temporaryModifiers) {
    collected.push(...profile.temporaryModifiers);
  }

  return collected;
}

/**
 * Collects all active semantic tags on an actor from credential, capital tier, traits, and extraTags.
 */
export function collectActorTags(
  profile: ActorRuleProfile,
  pack: RulePack,
): Set<string> {
  const tags = new Set<string>(profile.extraTags ?? []);

  const credential = getCredentialById(pack, profile.credentialId);
  if (credential) {
    for (const tag of credential.tags) tags.add(tag);
  }

  if (profile.capitalTierId) {
    const capital = getCapitalTierById(pack, profile.capitalTierId);
    if (capital) {
      for (const tag of capital.tags) tags.add(tag);
    }
  }

  for (const traitId of profile.traits) {
    const trait = getTraitById(pack, traitId);
    if (!trait) continue;
    for (const tag of trait.tags) tags.add(tag);
  }

  return tags;
}

/**
 * Unified CK3-style Modifier Pipeline:
 * Applies additive modifiers first, then multiplicative modifiers, returning
 * both the final number and a UI-ready contribution breakdown.
 */
export function resolveStatWithBreakdown(
  stat: string,
  baseValue: number,
  modifiers: readonly ActiveModifier[],
): StatBreakdown {
  const relevant = modifiers.filter((m) => m.stat === stat);
  const contributions: StatContribution[] = [];

  let addSum = 0;
  let mulFactor = 1;

  for (const m of relevant) {
    contributions.push({
      sourceId: m.sourceId,
      sourceLabel: m.sourceLabel,
      op: m.op,
      value: m.value,
    });
    if (m.op === 'add') {
      addSum += m.value;
    } else {
      mulFactor *= m.value;
    }
  }

  const rawFinal = (baseValue + addSum) * mulFactor;
  const final = Math.round(rawFinal * 1000) / 1000;

  return {
    stat,
    base: baseValue,
    final,
    contributions,
  };
}

/**
 * Resolves all declared attributes in the RulePack for an actor, returning
 * a map of statId -> StatBreakdown.
 */
export function resolveAllAttributes(
  profile: ActorRuleProfile,
  pack: RulePack,
  effectiveTitleId?: string,
): Record<string, StatBreakdown> {
  const modifiers = collectActorModifiers(profile, pack, effectiveTitleId);
  const result: Record<string, StatBreakdown> = {};

  for (const attr of pack.attributes) {
    const base =
      profile.baseAttributes[attr.id] ?? pack.creationConfig.baseAttributeValue;
    result[attr.id] = resolveStatWithBreakdown(attr.id, base, modifiers);
  }

  return result;
}
