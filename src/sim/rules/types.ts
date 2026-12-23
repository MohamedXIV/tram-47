import { z } from 'zod';

/**
 * D-17: CK3-Inspired Data-Driven Rules, Modifier Pipeline & Trigger Engine
 *
 * Core architectural principle: the simulation engine never hardcodes specific
 * credentials, traits, civil grades, royal titles, or appearance unlocks.
 * Everything is defined as Zod-validated data in RulePacks that can be extended
 * or overridden by future expansions or mods without changing engine code.
 */

export const BilingualTextSchema = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

export const ModifierSchema = z.object({
  stat: z.string().min(1),
  op: z.enum(['add', 'mul']),
  value: z.number(),
});

export type ModifierSpec = z.infer<typeof ModifierSchema>;

export interface ActiveModifier extends ModifierSpec {
  sourceId: string;
  sourceLabel?: { ar: string; en: string };
}

export interface StatContribution {
  sourceId: string;
  sourceLabel?: { ar: string; en: string };
  op: 'add' | 'mul';
  value: number;
}

export interface StatBreakdown {
  stat: string;
  base: number;
  final: number;
  contributions: StatContribution[];
}

export type TriggerNode =
  | { all: TriggerNode[] }
  | { any: TriggerNode[] }
  | { not: TriggerNode }
  | { statGte: [string, number] }
  | { statLte: [string, number] }
  | { hasTrait: string }
  | { notTrait: string }
  | { hasCredential: string }
  | { hasTag: string }
  | { annualSalaryGte: number }
  | { moneyGte: number }
  | { ownedUnitsGte: number }
  | { philanthropyGte: number }
  | { civilGradeAtLeast: string }
  | { socialTitleAtLeast: string }
  | { knowsPlace: string };

export const TriggerNodeSchema: z.ZodType<TriggerNode> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(TriggerNodeSchema) }).strict(),
    z.object({ any: z.array(TriggerNodeSchema) }).strict(),
    z.object({ not: TriggerNodeSchema }).strict(),
    z.object({ statGte: z.tuple([z.string().min(1), z.number()]) }).strict(),
    z.object({ statLte: z.tuple([z.string().min(1), z.number()]) }).strict(),
    z.object({ hasTrait: z.string().min(1) }).strict(),
    z.object({ notTrait: z.string().min(1) }).strict(),
    z.object({ hasCredential: z.string().min(1) }).strict(),
    z.object({ hasTag: z.string().min(1) }).strict(),
    z.object({ annualSalaryGte: z.number() }).strict(),
    z.object({ moneyGte: z.number() }).strict(),
    z.object({ ownedUnitsGte: z.number().int().nonnegative() }).strict(),
    z.object({ philanthropyGte: z.number().nonnegative() }).strict(),
    z.object({ civilGradeAtLeast: z.string().min(1) }).strict(),
    z.object({ socialTitleAtLeast: z.string().min(1) }).strict(),
    z.object({ knowsPlace: z.string().min(1) }).strict(),
  ]),
);

export const AttributeDefinitionSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  description: BilingualTextSchema,
});

export const CredentialDefinitionSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  description: BilingualTextSchema,
  pointCost: z.number().int(),
  startingGradeId: z.string().min(1),
  tags: z.array(z.string()).default([]),
  modifiers: z.array(ModifierSchema).default([]),
});

export const CapitalTierDefinitionSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  description: BilingualTextSchema,
  pointCost: z.number().int(),
  startingMoney: z.number().nonnegative(),
  tags: z.array(z.string()).default([]),
  modifiers: z.array(ModifierSchema).default([]),
});

export const TraitDefinitionSchema = z.object({
  id: z.string().min(1),
  label: BilingualTextSchema,
  description: BilingualTextSchema,
  kind: z.enum(['positive', 'flaw', 'neutral']),
  /** Positive cost spends budget; negative cost (flaw) refunds budget points. */
  pointCost: z.number().int(),
  exclusiveGroup: z.string().min(1).optional(),
  opposites: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  modifiers: z.array(ModifierSchema).default([]),
});

export const CivilGradeDefinitionSchema = z.object({
  id: z.string().min(1),
  rankOrder: z.number().int().nonnegative(),
  label: BilingualTextSchema,
  minAnnualSalary: z.number().nonnegative(),
  promotionTrigger: TriggerNodeSchema.optional(),
  modifiers: z.array(ModifierSchema).default([]),
});

export const SocialTitleDefinitionSchema = z.object({
  id: z.string().min(1),
  rankOrder: z.number().int().nonnegative(),
  label: BilingualTextSchema,
  honorific: BilingualTextSchema,
  acquisitionMode: z.enum(['derived', 'royal_decree']),
  eligibilityTrigger: TriggerNodeSchema.optional(),
  modifiers: z.array(ModifierSchema).default([]),
});

export const AppearanceSlotSchema = z.enum(['head', 'body', 'hat', 'accessory']);
export type AppearanceSlot = z.infer<typeof AppearanceSlotSchema>;

export const AppearanceUnlockDefinitionSchema = z.object({
  id: z.string().min(1),
  slot: AppearanceSlotSchema,
  label: BilingualTextSchema,
  unlockTrigger: TriggerNodeSchema,
});

export const CreationConfigSchema = z.object({
  pointBudget: z.number().int().positive(),
  maxFlawRefund: z.number().int().nonnegative(),
  baseAttributeValue: z.number().int().positive(),
  minAttributeValue: z.number().int().nonnegative(),
  maxAttributeValue: z.number().int().positive(),
  attributePointCost: z.number().int().positive(),
});

export const RulePackSchema = z.object({
  packId: z.string().min(1),
  version: z.number().int().positive(),
  creationConfig: CreationConfigSchema,
  attributes: z.array(AttributeDefinitionSchema).min(1),
  credentials: z.array(CredentialDefinitionSchema).min(1),
  capitalTiers: z.array(CapitalTierDefinitionSchema).min(1),
  traits: z.array(TraitDefinitionSchema),
  civilGrades: z.array(CivilGradeDefinitionSchema).min(1),
  socialTitles: z.array(SocialTitleDefinitionSchema).min(1),
  appearanceUnlocks: z.array(AppearanceUnlockDefinitionSchema),
});

export const RulePackPatchSchema = z.object({
  packId: z.string().min(1),
  version: z.number().int().positive().default(1),
  creationConfig: CreationConfigSchema.partial().optional(),
  attributes: z.array(AttributeDefinitionSchema).optional(),
  credentials: z.array(CredentialDefinitionSchema).optional(),
  capitalTiers: z.array(CapitalTierDefinitionSchema).optional(),
  traits: z.array(TraitDefinitionSchema).optional(),
  civilGrades: z.array(CivilGradeDefinitionSchema).optional(),
  socialTitles: z.array(SocialTitleDefinitionSchema).optional(),
  appearanceUnlocks: z.array(AppearanceUnlockDefinitionSchema).optional(),
});

export type AttributeDefinition = z.infer<typeof AttributeDefinitionSchema>;
export type CredentialDefinition = z.infer<typeof CredentialDefinitionSchema>;
export type CapitalTierDefinition = z.infer<typeof CapitalTierDefinitionSchema>;
export type TraitDefinition = z.infer<typeof TraitDefinitionSchema>;
export type CivilGradeDefinition = z.infer<typeof CivilGradeDefinitionSchema>;
export type SocialTitleDefinition = z.infer<typeof SocialTitleDefinitionSchema>;
export type AppearanceUnlockDefinition = z.infer<typeof AppearanceUnlockDefinitionSchema>;
export type CreationConfig = z.infer<typeof CreationConfigSchema>;
export type RulePack = z.infer<typeof RulePackSchema>;
export type RulePackPatch = z.infer<typeof RulePackPatchSchema>;

/**
 * Composed rule profile attached to an ActorEntity (player or NPC).
 * Stores canonical truth only; final stats, effective titles, and unlocks are derived.
 */
export interface ActorRuleProfile {
  baseAttributes: Record<string, number>;
  credentialId: string;
  capitalTierId?: string;
  traits: string[];
  civilGradeId: string;
  /** Royal decree titles explicitly conferred (e.g. bey_2nd, bey_1st, pasha). */
  grantedRoyalTitleId?: string;
  annualSalary: number;
  philanthropyTotal: number;
  extraTags?: string[];
  temporaryModifiers?: ActiveModifier[];
  /** Equipped unlocked appearance IDs keyed by slot ('none' explicitly unequips). */
  equippedAppearances?: Partial<Record<AppearanceSlot, string>>;
}

export interface RuleEvaluationContext {
  profile: ActorRuleProfile;
  money: number;
  ownedUnitCount: number;
  knownPlaces?: ReadonlySet<string>;
}
