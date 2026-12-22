import rawCairo1947Rules from '../../../content/rules/cairo_1947_rules.json';
import {
  RulePackPatchSchema,
  RulePackSchema,
  type RulePack,
  type RulePackPatch,
} from './types';

function mergeById<T extends { id: string }>(
  baseItems: readonly T[],
  patchItems?: readonly T[],
): T[] {
  if (!patchItems || patchItems.length === 0) {
    return [...baseItems];
  }
  const byId = new Map<string, T>();
  for (const item of baseItems) {
    byId.set(item.id, item);
  }
  for (const item of patchItems) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

/**
 * Loads and validates the canonical 1947 Cairo RulePack from JSON.
 */
export const DEFAULT_CAIRO_1947_RULE_PACK: RulePack =
  RulePackSchema.parse(rawCairo1947Rules);

/**
 * Merges one or more expansion/mod RulePackPatch definitions onto a base RulePack.
 * Matching IDs override the base entry; new IDs are appended cleanly.
 * Zero engine code changes are required to add credentials, traits, ranks, titles, or unlocks.
 */
export function mergeRulePacks(
  basePack: RulePack,
  ...rawPatches: readonly unknown[]
): RulePack {
  let merged: RulePack = {
    ...basePack,
    creationConfig: { ...basePack.creationConfig },
    attributes: [...basePack.attributes],
    credentials: [...basePack.credentials],
    capitalTiers: [...basePack.capitalTiers],
    traits: [...basePack.traits],
    civilGrades: [...basePack.civilGrades],
    socialTitles: [...basePack.socialTitles],
    appearanceUnlocks: [...basePack.appearanceUnlocks],
  };

  for (const rawPatch of rawPatches) {
    const patch: RulePackPatch = RulePackPatchSchema.parse(rawPatch);
    merged = RulePackSchema.parse({
      packId: `${merged.packId}+${patch.packId}`,
      version: merged.version,
      creationConfig: {
        ...merged.creationConfig,
        ...(patch.creationConfig ?? {}),
      },
      attributes: mergeById(merged.attributes, patch.attributes),
      credentials: mergeById(merged.credentials, patch.credentials),
      capitalTiers: mergeById(merged.capitalTiers, patch.capitalTiers),
      traits: mergeById(merged.traits, patch.traits),
      civilGrades: mergeById(merged.civilGrades, patch.civilGrades),
      socialTitles: mergeById(merged.socialTitles, patch.socialTitles),
      appearanceUnlocks: mergeById(merged.appearanceUnlocks, patch.appearanceUnlocks),
    });
  }

  return merged;
}

export function getCredentialById(pack: RulePack, id: string) {
  return pack.credentials.find((c) => c.id === id);
}

export function getCapitalTierById(pack: RulePack, id: string) {
  return pack.capitalTiers.find((c) => c.id === id);
}

export function getTraitById(pack: RulePack, id: string) {
  return pack.traits.find((t) => t.id === id);
}

export function getCivilGradeById(pack: RulePack, id: string) {
  return pack.civilGrades.find((g) => g.id === id);
}

export function getSocialTitleById(pack: RulePack, id: string) {
  return pack.socialTitles.find((t) => t.id === id);
}
