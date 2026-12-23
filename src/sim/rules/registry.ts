import rawCairo1947Rules from '../../../content/rules/cairo_1947_rules.json';
import {
  RulePackPatchSchema,
  RulePackSchema,
  type RulePack,
  type RulePackPatch,
} from './types';

export const RULE_PACK_MODS_STORAGE_KEY = 'tram47_rule_pack_mods_v1';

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
 * Built-in example expansion/mod patch players can load in one click from Settings
 * or export as a JSON template to author their own mods.
 */
export const SAMPLE_ALEXANDRIA_1947_MOD_PATCH: RulePackPatch =
  RulePackPatchSchema.parse({
    packId: 'mod_alexandria_1947',
    version: 1,
    credentials: [
      {
        id: 'diploma_engineering',
        label: {
          ar: 'دبلوم الهندسة التطبيقية',
          en: 'Applied Engineering Diploma',
        },
        description: {
          ar: 'تأهيل هندسي عملي لمشروعات السكك الحديدية والمباني الحديثة في القاهرة والإسكندرية.',
          en: 'Practical engineering training for 1947 railways and modern urban works.',
        },
        pointCost: 3,
        startingGradeId: 'grade_7',
        tags: ['educated', 'technical', 'modernist'],
        modifiers: [
          { stat: 'intellect', op: 'add', value: 1 },
          { stat: 'stewardship', op: 'add', value: 2 },
        ],
      },
    ],
    traits: [
      {
        id: 'alexandrian_cosmopolitan',
        label: { ar: 'روح إسكندرانية', en: 'Alexandrian Cosmopolitan' },
        description: {
          ar: 'ثقافة بحرية ولباقة راقية تفتح أبواب الصالونات وتضفي هيبة خاصة.',
          en: 'Mediterranean poise and salon polish that turn heads across Cairo.',
        },
        kind: 'positive',
        pointCost: 2,
        opposites: ['shy_mannered'],
        tags: ['cosmopolitan', 'appearance_elite'],
        modifiers: [
          { stat: 'eloquence', op: 'add', value: 1 },
          { stat: 'presence', op: 'add', value: 2 },
        ],
      },
    ],
    appearanceUnlocks: [
      {
        id: 'accessory_brass_monocle',
        slot: 'accessory',
        label: {
          ar: 'نظارة أحادية بإطار نحاسي',
          en: 'Brass-Rimmed Monocle',
        },
        unlockTrigger: {
          any: [
            { hasTrait: 'alexandrian_cosmopolitan' },
            { statGte: ['presence', 4] },
          ],
        },
      },
    ],
  });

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
      appearanceUnlocks: mergeById(
        merged.appearanceUnlocks,
        patch.appearanceUnlocks,
      ),
    });
  }

  return merged;
}

export function buildActiveRulePack(
  patches: readonly RulePackPatch[],
): RulePack {
  if (patches.length === 0) {
    return DEFAULT_CAIRO_1947_RULE_PACK;
  }
  return mergeRulePacks(DEFAULT_CAIRO_1947_RULE_PACK, ...patches);
}

export function parseRulePackModJson(
  rawJson: string,
): { ok: true; patch: RulePackPatch } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : 'syntax error'}`,
    };
  }

  const result = RulePackPatchSchema.safeParse(parsed);
  if (!result.success) {
    const summary = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join(' | ');
    return { ok: false, error: summary };
  }

  return { ok: true, patch: result.data };
}

export function loadStoredModPatches(): RulePackPatch[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RULE_PACK_MODS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: RulePackPatch[] = [];
    for (const item of parsed) {
      const res = RulePackPatchSchema.safeParse(item);
      if (res.success) {
        valid.push(res.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveStoredModPatches(patches: readonly RulePackPatch[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    if (patches.length === 0) {
      window.localStorage.removeItem(RULE_PACK_MODS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        RULE_PACK_MODS_STORAGE_KEY,
        JSON.stringify(patches),
      );
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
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
