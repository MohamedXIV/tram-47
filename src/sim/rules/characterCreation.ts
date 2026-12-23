import { resolveAllAttributes } from './modifiers';
import {
  evaluateAppearanceUnlocks,
  deriveEffectiveSocialTitle,
} from './ranks';
import {
  DEFAULT_CAIRO_1947_RULE_PACK,
  getCapitalTierById,
  getCivilGradeById,
  getCredentialById,
  getTraitById,
} from './registry';
import type {
  ActorRuleProfile,
  AppearanceSlot,
  AppearanceUnlockDefinition,
  RuleEvaluationContext,
  RulePack,
  SocialTitleDefinition,
  StatBreakdown,
} from './types';

export interface CharacterCreationDraft {
  name: string;
  credentialId: string;
  capitalTierId: string;
  /** Base attribute allocations before credential/trait modifiers. */
  baseAttributes: Record<string, number>;
  traits: string[];
  equippedAppearances?: Partial<Record<AppearanceSlot, string>>;
}

export type CreationValidationErrorCode =
  | 'UNKNOWN_CREDENTIAL'
  | 'UNKNOWN_CAPITAL_TIER'
  | 'UNKNOWN_TRAIT'
  | 'DUPLICATE_TRAIT'
  | 'OPPOSITE_TRAITS'
  | 'EXCLUSIVE_GROUP_CONFLICT'
  | 'ATTRIBUTE_OUT_OF_BOUNDS'
  | 'FLAW_REFUND_CAP_EXCEEDED'
  | 'BUDGET_EXCEEDED';

export interface CreationValidationError {
  code: CreationValidationErrorCode;
  detail: string;
}

export interface CharacterCreationPreview {
  valid: boolean;
  errors: CreationValidationError[];
  budget: number;
  pointsSpent: number;
  flawPointsRefunded: number;
  pointsRemaining: number;
  startingMoney: number;
  startingGradeId: string;
  startingAnnualSalary: number;
  startingSocialTitle: SocialTitleDefinition;
  resolvedAttributes: Record<string, StatBreakdown>;
  unlockedAppearances: AppearanceUnlockDefinition[];
}

export interface InitialPlayerBootstrap {
  name: string;
  profile: ActorRuleProfile;
  startingMoney: number;
  effectiveSocialTitle: SocialTitleDefinition;
  resolvedAttributes: Record<string, StatBreakdown>;
  unlockedAppearanceIds: string[];
}

export function createDefaultCharacterDraft(
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
): CharacterCreationDraft {
  const baseAttributes: Record<string, number> = {};
  for (const attr of pack.attributes) {
    baseAttributes[attr.id] = pack.creationConfig.baseAttributeValue;
  }
  return {
    name: '',
    credentialId: pack.credentials[0].id,
    capitalTierId: pack.capitalTiers[0].id,
    baseAttributes,
    traits: [],
  };
}

/**
 * Pure CK3-style Point-Buy Validator & Live Previewer:
 * Computes exact point costs, flaw refunds (capped), trait conflicts,
 * starting civil grade & social title, resolved stat breakdowns, and unlocked
 * Paper-Doll appearance elements.
 */
export function validateCharacterCreation(
  draft: CharacterCreationDraft,
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
): CharacterCreationPreview {
  const errors: CreationValidationError[] = [];
  const cfg = pack.creationConfig;

  const credential = getCredentialById(pack, draft.credentialId);
  if (!credential) {
    errors.push({
      code: 'UNKNOWN_CREDENTIAL',
      detail: `Unknown credential: ${draft.credentialId}`,
    });
  }

  const capitalTier = getCapitalTierById(pack, draft.capitalTierId);
  if (!capitalTier) {
    errors.push({
      code: 'UNKNOWN_CAPITAL_TIER',
      detail: `Unknown capital tier: ${draft.capitalTierId}`,
    });
  }

  let pointsSpent = 0;
  let flawPointsRefunded = 0;

  if (credential) pointsSpent += credential.pointCost;
  if (capitalTier) pointsSpent += capitalTier.pointCost;

  // Attribute allocation delta relative to baseAttributeValue
  const normalizedBaseAttrs: Record<string, number> = {};
  for (const attr of pack.attributes) {
    const val = draft.baseAttributes[attr.id] ?? cfg.baseAttributeValue;
    normalizedBaseAttrs[attr.id] = val;

    if (val < cfg.minAttributeValue || val > cfg.maxAttributeValue) {
      errors.push({
        code: 'ATTRIBUTE_OUT_OF_BOUNDS',
        detail: `${attr.id}=${val} outside [${cfg.minAttributeValue}, ${cfg.maxAttributeValue}]`,
      });
    } else {
      const delta = val - cfg.baseAttributeValue;
      pointsSpent += delta * cfg.attributePointCost;
    }
  }

  // Trait validation: duplicates, opposites, exclusive groups, and flaw refund cap
  const seenTraits = new Set<string>();
  const seenGroups = new Map<string, string>();
  const resolvedTraitDefs = [];

  for (const traitId of draft.traits) {
    if (seenTraits.has(traitId)) {
      errors.push({
        code: 'DUPLICATE_TRAIT',
        detail: `Duplicate trait: ${traitId}`,
      });
      continue;
    }
    seenTraits.add(traitId);

    const def = getTraitById(pack, traitId);
    if (!def) {
      errors.push({
        code: 'UNKNOWN_TRAIT',
        detail: `Unknown trait: ${traitId}`,
      });
      continue;
    }
    resolvedTraitDefs.push(def);

    if (def.exclusiveGroup) {
      const existing = seenGroups.get(def.exclusiveGroup);
      if (existing) {
        errors.push({
          code: 'EXCLUSIVE_GROUP_CONFLICT',
          detail: `Traits "${existing}" and "${def.id}" share exclusive group "${def.exclusiveGroup}"`,
        });
      } else {
        seenGroups.set(def.exclusiveGroup, def.id);
      }
    }

    if (def.pointCost >= 0) {
      pointsSpent += def.pointCost;
    } else {
      flawPointsRefunded += Math.abs(def.pointCost);
      pointsSpent += def.pointCost;
    }
  }

  for (const def of resolvedTraitDefs) {
    for (const oppositeId of def.opposites) {
      if (seenTraits.has(oppositeId)) {
        errors.push({
          code: 'OPPOSITE_TRAITS',
          detail: `Traits "${def.id}" and "${oppositeId}" are mutually exclusive opposites`,
        });
      }
    }
  }

  if (flawPointsRefunded > cfg.maxFlawRefund) {
    errors.push({
      code: 'FLAW_REFUND_CAP_EXCEEDED',
      detail: `Flaw refunds (${flawPointsRefunded}) exceed maxFlawRefund (${cfg.maxFlawRefund})`,
    });
  }

  const pointsRemaining = cfg.pointBudget - pointsSpent;
  if (pointsRemaining < 0) {
    errors.push({
      code: 'BUDGET_EXCEEDED',
      detail: `Spent ${pointsSpent} points on a ${cfg.pointBudget}-point budget`,
    });
  }

  const startingGradeId = credential?.startingGradeId ?? pack.civilGrades[0].id;
  const startingGrade = getCivilGradeById(pack, startingGradeId) ?? pack.civilGrades[0];
  const startingMoney = capitalTier?.startingMoney ?? 0;

  const previewProfile: ActorRuleProfile = {
    baseAttributes: normalizedBaseAttrs,
    credentialId: credential?.id ?? pack.credentials[0].id,
    capitalTierId: capitalTier?.id,
    traits: resolvedTraitDefs.map((t) => t.id),
    civilGradeId: startingGrade.id,
    annualSalary: startingGrade.minAnnualSalary,
    philanthropyTotal: 0,
  };

  const previewCtx: RuleEvaluationContext = {
    profile: previewProfile,
    money: startingMoney,
    ownedUnitCount: 0,
  };

  const startingSocialTitle = deriveEffectiveSocialTitle(previewCtx, pack);
  const resolvedAttributes = resolveAllAttributes(
    previewProfile,
    pack,
    startingSocialTitle.id,
  );
  const unlockedAppearances = evaluateAppearanceUnlocks(previewCtx, pack);

  return {
    valid: errors.length === 0,
    errors,
    budget: cfg.pointBudget,
    pointsSpent,
    flawPointsRefunded,
    pointsRemaining,
    startingMoney,
    startingGradeId: startingGrade.id,
    startingAnnualSalary: startingGrade.minAnnualSalary,
    startingSocialTitle,
    resolvedAttributes,
    unlockedAppearances,
  };
}

/**
 * Materializes a validated CharacterCreationDraft into an initial ActorRuleProfile
 * and bootstrap payload ready to initialize a new game.
 */
export function buildInitialPlayerProfile(
  draft: CharacterCreationDraft,
  pack: RulePack = DEFAULT_CAIRO_1947_RULE_PACK,
): InitialPlayerBootstrap {
  const preview = validateCharacterCreation(draft, pack);
  if (!preview.valid) {
    const reasons = preview.errors.map((e) => `${e.code}: ${e.detail}`).join('; ');
    throw new Error(`Invalid character creation draft: ${reasons}`);
  }

  const baseAttributes: Record<string, number> = {};
  for (const attr of pack.attributes) {
    baseAttributes[attr.id] =
      draft.baseAttributes[attr.id] ?? pack.creationConfig.baseAttributeValue;
  }

  const unlockedSet = new Set(preview.unlockedAppearances.map((a) => a.id));
  const sanitizedEquipped: Partial<Record<AppearanceSlot, string>> = {};
  if (draft.equippedAppearances) {
    for (const [slot, id] of Object.entries(draft.equippedAppearances) as Array<
      [AppearanceSlot, string | undefined]
    >) {
      if (id === 'none' || (id && unlockedSet.has(id))) {
        sanitizedEquipped[slot] = id;
      }
    }
  }

  const profile: ActorRuleProfile = {
    baseAttributes,
    credentialId: draft.credentialId,
    capitalTierId: draft.capitalTierId,
    traits: [...draft.traits],
    civilGradeId: preview.startingGradeId,
    annualSalary: preview.startingAnnualSalary,
    philanthropyTotal: 0,
    equippedAppearances:
      Object.keys(sanitizedEquipped).length > 0 ? sanitizedEquipped : undefined,
  };

  return {
    name: draft.name.trim(),
    profile,
    startingMoney: preview.startingMoney,
    effectiveSocialTitle: preview.startingSocialTitle,
    resolvedAttributes: preview.resolvedAttributes,
    unlockedAppearanceIds: preview.unlockedAppearances.map((a) => a.id),
  };
}
