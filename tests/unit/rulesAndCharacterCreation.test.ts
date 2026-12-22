import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAIRO_1947_RULE_PACK,
  buildInitialPlayerProfile,
  collectActorModifiers,
  createDefaultCharacterDraft,
  deriveEffectiveSocialTitle,
  evaluateAppearanceUnlocks,
  evaluateTrigger,
  explainTrigger,
  listEligiblePromotions,
  listEligibleRoyalTitles,
  mergeRulePacks,
  resolveStatWithBreakdown,
  validateCharacterCreation,
  type ActorRuleProfile,
  type RuleEvaluationContext,
} from '../../src/sim/rules';

describe('D-17: CK3-Inspired Data-Driven Rules, Modifiers, Triggers & 1947 Ranks', () => {
  it('loads and Zod-validates the canonical 1947 Cairo RulePack', () => {
    expect(DEFAULT_CAIRO_1947_RULE_PACK.packId).toBe('cairo_1947_core');
    expect(DEFAULT_CAIRO_1947_RULE_PACK.creationConfig.pointBudget).toBe(10);
    expect(DEFAULT_CAIRO_1947_RULE_PACK.attributes.map((a) => a.id)).toEqual([
      'intellect',
      'eloquence',
      'stewardship',
      'presence',
    ]);
    expect(DEFAULT_CAIRO_1947_RULE_PACK.credentials.length).toBeGreaterThanOrEqual(7);
    expect(DEFAULT_CAIRO_1947_RULE_PACK.civilGrades.length).toBe(11);
    expect(DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.map((t) => t.id)).toEqual([
      'none',
      'effendi',
      'bey_2nd',
      'bey_1st',
      'pasha',
    ]);
  });

  it('merges a custom expansion/mod RulePackPatch without touching engine code', () => {
    const moddedPack = mergeRulePacks(DEFAULT_CAIRO_1947_RULE_PACK, {
      packId: 'alexandria_press_mod',
      credentials: [
        {
          id: 'journalism_diploma',
          label: { ar: 'دبلوم الصحافة', en: 'Journalism Diploma' },
          description: { ar: 'مؤهل صحفي مضاف كإضافة.', en: 'Mod-added press credential.' },
          pointCost: 3,
          startingGradeId: 'grade_7',
          tags: ['press_track', 'effendi_eligible'],
          modifiers: [{ stat: 'eloquence', op: 'add', value: 2 }],
        },
      ],
      traits: [
        {
          id: 'night_owl_writer',
          label: { ar: 'ساهر القلم', en: 'Night-Owl Writer' },
          description: { ar: 'يكتب المقالات ليلاً.', en: 'Writes columns late at night.' },
          kind: 'positive',
          pointCost: 1,
          opposites: [],
          tags: ['press_bonus'],
          modifiers: [{ stat: 'intellect', op: 'add', value: 1 }],
        },
      ],
    });

    const draft = {
      ...createDefaultCharacterDraft(moddedPack),
      name: 'فريد',
      credentialId: 'journalism_diploma',
      capitalTierId: 'comfortable_savings',
      traits: ['night_owl_writer'],
    };

    const preview = validateCharacterCreation(draft, moddedPack);
    expect(preview.valid).toBe(true);
    expect(preview.pointsSpent).toBe(6); // 3 credential + 2 capital + 1 trait
    expect(preview.startingGradeId).toBe('grade_7');
    expect(preview.startingSocialTitle.id).toBe('effendi');
    expect(preview.resolvedAttributes.eloquence.final).toBe(5); // 3 base + 2 mod credential
    expect(preview.resolvedAttributes.intellect.final).toBe(4); // 3 base + 1 mod trait
  });

  it('computes unified modifier pipeline with add-then-mul ordering and full tooltip breakdown', () => {
    const profile: ActorRuleProfile = {
      baseAttributes: { intellect: 4, eloquence: 3, stewardship: 3, presence: 3 },
      credentialId: 'licence_law',
      capitalTierId: 'landed_inheritance',
      traits: ['meticulous_clerk'],
      civilGradeId: 'grade_6',
      annualSalary: 180,
      philanthropyTotal: 0,
      temporaryModifiers: [
        {
          stat: 'intellect',
          op: 'mul',
          value: 1.5,
          sourceId: 'event:morning_coffee',
          sourceLabel: { ar: 'قهوة الصباح', en: 'Morning Coffee' },
        },
      ],
    };

    const mods = collectActorModifiers(profile, DEFAULT_CAIRO_1947_RULE_PACK, 'effendi');
    const intellect = resolveStatWithBreakdown('intellect', 4, mods);
    // (4 base + 1 licence_law + 1 meticulous_clerk) * 1.5 = 9
    expect(intellect.final).toBe(9);
    expect(intellect.contributions.map((c) => c.sourceId)).toEqual([
      'credential:licence_law',
      'trait:meticulous_clerk',
      'event:morning_coffee',
    ]);
  });

  it('validates CK3-style point budget, flaw refunds, opposite traits, and high-presence appearance unlocks', () => {
    // 1) Valid build using a flaw refund (+2) to afford Law Degree (5) + Comfortable Savings (2) + Dashing (2) + +3 presence (3) = 12 - 2 = 10 pts
    const validDraft = {
      ...createDefaultCharacterDraft(),
      name: 'أحمد أفندي',
      credentialId: 'licence_law',
      capitalTierId: 'comfortable_savings',
      baseAttributes: { intellect: 3, eloquence: 3, stewardship: 3, presence: 5 }, // +2 pts
      traits: ['dashing_presence', 'spendthrift'], // +2 - 2 = 0 net (total 5+2+2+0 = 9 <= 10)
    };
    const preview = validateCharacterCreation(validDraft);
    expect(preview.valid).toBe(true);
    expect(preview.flawPointsRefunded).toBe(2);
    expect(preview.pointsSpent).toBe(9);
    expect(preview.pointsRemaining).toBe(1);
    expect(preview.startingGradeId).toBe('grade_6');
    expect(preview.startingSocialTitle.id).toBe('effendi');

    // High presence (5 base + 2 dashing + 1 grade_6 + 1 effendi = 9) unlocks film-star hair & tailored suit
    const unlockedIds = preview.unlockedAppearances.map((a) => a.id);
    expect(unlockedIds).toContain('attire_effendi_suit');
    expect(unlockedIds).toContain('portrait_film_star_hair');
    expect(unlockedIds).toContain('attire_soliman_pasha_tailored');

    const bootstrap = buildInitialPlayerProfile(validDraft);
    expect(bootstrap.startingMoney).toBe(65);
    expect(bootstrap.unlockedAppearanceIds).toEqual(unlockedIds);

    // 2) Opposite & exclusive-group trait conflict rejected
    const conflictDraft = {
      ...createDefaultCharacterDraft(),
      traits: ['ibn_balad', 'shy_mannered'],
    };
    const conflictPreview = validateCharacterCreation(conflictDraft);
    expect(conflictPreview.valid).toBe(false);
    expect(conflictPreview.errors.some((e) => e.code === 'OPPOSITE_TRAITS')).toBe(true);
    expect(conflictPreview.errors.some((e) => e.code === 'EXCLUSIVE_GROUP_CONFLICT')).toBe(true);

    // 3) Budget overflow rejected
    const overBudgetDraft = {
      ...createDefaultCharacterDraft(),
      credentialId: 'licence_law', // 5
      capitalTierId: 'landed_inheritance', // 5
      traits: ['quick_witted'], // +2 => 12 > 10
    };
    const overPreview = validateCharacterCreation(overBudgetDraft);
    expect(overPreview.valid).toBe(false);
    expect(overPreview.errors.some((e) => e.code === 'BUDGET_EXCEEDED')).toBe(true);
  });

  it('couples 1947 Civil Service Grades and Royal Titles via both Civil Salary and Notable Property paths', () => {
    // Path A: Civil Service Grade 2 with 800 EGP/yr unlocks Bey 2nd Class, but cannot reach Grade 1 until granted Bey 2nd Class
    const seniorClerkCtx: RuleEvaluationContext = {
      profile: {
        baseAttributes: { intellect: 6, eloquence: 6, stewardship: 5, presence: 4 },
        credentialId: 'licence_law',
        traits: [],
        civilGradeId: 'grade_2',
        annualSalary: 800,
        philanthropyTotal: 0,
      },
      money: 150,
      ownedUnitCount: 0,
    };

    expect(deriveEffectiveSocialTitle(seniorClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).id).toBe(
      'effendi',
    );
    expect(
      listEligibleRoyalTitles(seniorClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).map((t) => t.id),
    ).toEqual(['bey_2nd']);
    // Grade 1 requires socialTitleAtLeast: bey_2nd -> blocked before royal decree
    expect(
      listEligiblePromotions(seniorClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).map((g) => g.id),
    ).toEqual([]);

    // Once Bey 2nd Class is conferred, Grade 1 promotion & silver cane unlock immediately!
    const beyClerkCtx: RuleEvaluationContext = {
      ...seniorClerkCtx,
      profile: {
        ...seniorClerkCtx.profile,
        grantedRoyalTitleId: 'bey_2nd',
      },
    };
    expect(deriveEffectiveSocialTitle(beyClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).id).toBe(
      'bey_2nd',
    );
    expect(
      listEligiblePromotions(beyClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).map((g) => g.id),
    ).toContain('grade_1');
    expect(
      evaluateAppearanceUnlocks(beyClerkCtx, DEFAULT_CAIRO_1947_RULE_PACK).map((a) => a.id),
    ).toContain('accessory_silver_cane');

    // Path B: Self-made Landlord / Merchant (Primary certificate, Grade 9, low salary, 3 owned units + 250 EGP philanthropy)
    const notableCtx: RuleEvaluationContext = {
      profile: {
        baseAttributes: { intellect: 4, eloquence: 4, stewardship: 6, presence: 4 },
        credentialId: 'none_primary',
        traits: [],
        civilGradeId: 'grade_9',
        annualSalary: 48,
        philanthropyTotal: 300,
      },
      money: 400,
      ownedUnitCount: 3,
    };
    expect(
      listEligibleRoyalTitles(notableCtx, DEFAULT_CAIRO_1947_RULE_PACK).map((t) => t.id),
    ).toEqual(['bey_2nd']);

    // explainTrigger reports met vs unmet branches cleanly
    const beyTrigger = DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.find(
      (t) => t.id === 'bey_2nd',
    )!.eligibilityTrigger!;
    expect(evaluateTrigger(beyTrigger, notableCtx, DEFAULT_CAIRO_1947_RULE_PACK)).toBe(true);
    const branches = explainTrigger(beyTrigger, notableCtx, DEFAULT_CAIRO_1947_RULE_PACK);
    expect(branches).toHaveLength(2);
    expect(branches[0].passed).toBe(false); // Civil salary branch unmet
    expect(branches[1].passed).toBe(true); // Notable property + philanthropy branch met
  });
});
