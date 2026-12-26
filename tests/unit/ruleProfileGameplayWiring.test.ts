import { describe, expect, it } from 'vitest';
import {
  createDefaultCharacterDraft,
  deriveOfficeShiftBonus,
  derivePropertyStewardshipAdjustment,
  deriveSocialInteractionBonus,
} from '../../src/sim/rules';
import type { OfficeShiftSummary } from '../../src/sim/types';
import { extractSimulationState, useGameStore } from '../../src/store/gameStore';
import {
  SAVE_SCHEMA_VERSION,
  buildSaveSnapshot,
  parseSaveSnapshot,
} from '../../src/store/saveDb';

describe('T-24: Live Simulation Wiring of playerRuleProfile (Office, Property, Social, Ranks, Save v3)', () => {
  it('applies CK3-style character creation to live store state including stranger_to_cairo blank wayfinding', () => {
    const store = useGameStore.getState();
    const ok = store.applyCharacterCreation({
      ...createDefaultCharacterDraft(),
      name: 'مصطفى أفندي',
      credentialId: 'licence_law', // 5 pts -> Grade 6 + Effendi
      capitalTierId: 'comfortable_savings', // 2 pts -> 65 EGP = 6500 piasters
      baseAttributes: { intellect: 4, eloquence: 4, stewardship: 3, presence: 4 }, // +3 pts -> 10 pts
      traits: ['stranger_to_cairo'], // -1 pt -> 9 pts total
    });

    expect(ok).toBe(true);
    const next = useGameStore.getState();
    expect(next.playerName).toBe('مصطفى أفندي');
    expect(next.piasters).toBe(6500);
    expect(next.playerRuleProfile.civilGradeId).toBe('grade_6');
    expect(next.knowledgeLedger).toEqual([]); // stranger_to_cairo clears starting district knowledge

    const snap = next.getPlayerRuleSnapshot();
    expect(snap.effectiveTitle.id).toBe('effendi');
    expect(snap.resolvedAttributes.eloquence.final).toBe(6); // 4 base + 2 licence_law
  });

  it('boosts live office shift earnings via Intellect and meticulous_clerk modifier', () => {
    const baseSummary: OfficeShiftSummary = {
      jobId: 'accounts_clerk',
      totalDossiers: 4,
      correctCount: 4,
      baseWagePiasters: 35,
      accuracyBonusPiasters: 32,
      banterBonusPiasters: 0,
      totalEarnedPiasters: 67,
      energyDelta: -30,
    };

    // High intellect (4 base + 1 licence_law + 1 meticulous_clerk = 6) + meticulous_clerk (x1.15)
    const ok = useGameStore.getState().applyCharacterCreation({
      ...createDefaultCharacterDraft(),
      name: 'كريم أفندي',
      credentialId: 'licence_law', // 5
      capitalTierId: 'rural_modest', // 0
      baseAttributes: { intellect: 4, eloquence: 3, stewardship: 3, presence: 3 }, // +1
      traits: ['meticulous_clerk'], // +1 => 7 pts
    });
    expect(ok).toBe(true);

    const beforePiasters = useGameStore.getState().piasters;
    const bonus = deriveOfficeShiftBonus(
      baseSummary,
      useGameStore.getState().playerRuleProfile,
      undefined,
      'effendi',
    );
    expect(bonus.extraPiasters).toBeGreaterThan(0);

    useGameStore.getState().completeOfficeShift(baseSummary);
    const afterPiasters = useGameStore.getState().piasters;
    expect(afterPiasters - beforePiasters).toBe(bonus.effectiveTotalPiasters);
    expect(afterPiasters - beforePiasters).toBeGreaterThan(baseSummary.totalEarnedPiasters);
  });

  it('adjusts weekly property/rent cost via Stewardship vs Spendthrift and supports Notable Bey 2nd Class path', () => {
    // 1) Stewardship reduces outgoing rent; Spendthrift increases it
    const thriftyAdj = derivePropertyStewardshipAdjustment(-200, {
      baseAttributes: { intellect: 3, eloquence: 3, stewardship: 6, presence: 3 },
      credentialId: 'bachelor_commerce', // +2 stewardship => 8 (max 20% discount)
      traits: [],
      civilGradeId: 'grade_6',
      annualSalary: 180,
      philanthropyTotal: 0,
    });
    expect(thriftyAdj.adjustedNetWeeklyDelta).toBe(-160);

    const spendthriftAdj = derivePropertyStewardshipAdjustment(-200, {
      baseAttributes: { intellect: 3, eloquence: 3, stewardship: 3, presence: 3 },
      credentialId: 'none_primary',
      traits: ['spendthrift'], // x1.2 expense multiplier
      civilGradeId: 'grade_9',
      annualSalary: 48,
      philanthropyTotal: 0,
    });
    expect(spendthriftAdj.adjustedNetWeeklyDelta).toBe(-240);

    // 2) Social bonus respects eloquence & presence
    const socialBonus = deriveSocialInteractionBonus({
      baseAttributes: { intellect: 3, eloquence: 5, stewardship: 3, presence: 5 },
      credentialId: 'licence_law',
      traits: ['ibn_balad'],
      civilGradeId: 'grade_6',
      annualSalary: 180,
      philanthropyTotal: 0,
    });
    expect(socialBonus.familiarityDeltaBonus).toBe(1);
    expect(socialBonus.respectDeltaBonus).toBe(1);
    expect(socialBonus.dailyCapBonus).toBe(1);

    // 3) Live store philanthropy + owned units -> royal decree Bey 2nd Class -> unlocks Grade 1 promotion
    useGameStore.setState((s) => ({
      ...s,
      piasters: 50000, // 500 EGP
      playerRuleProfile: {
        ...s.playerRuleProfile,
        civilGradeId: 'grade_2',
        annualSalary: 800,
        grantedRoyalTitleId: undefined,
        philanthropyTotal: 0,
      },
    }));

    expect(useGameStore.getState().donateToPhilanthropy(25000)).toBe(true);
    expect(useGameStore.getState().playerRuleProfile.philanthropyTotal).toBe(250);

    // Cannot promote to grade_1 before Bey 2nd Class
    expect(useGameStore.getState().requestCivilPromotion('grade_1')).toBe(false);

    // Petition Bey 2nd Class -> succeeds -> now Grade 1 promotion succeeds!
    expect(useGameStore.getState().petitionRoyalTitle('bey_2nd')).toBe(true);
    expect(useGameStore.getState().getPlayerRuleSnapshot().effectiveTitle.id).toBe('bey_2nd');
    expect(useGameStore.getState().requestCivilPromotion('grade_1')).toBe(true);
    expect(useGameStore.getState().playerRuleProfile.civilGradeId).toBe('grade_1');
    expect(useGameStore.getState().playerRuleProfile.annualSalary).toBeGreaterThanOrEqual(1200);
  });

  it('persists and restores playerName & playerRuleProfile cleanly under Save Schema v6', () => {
    const persisted = extractSimulationState(useGameStore.getState());
    const snap = buildSaveSnapshot(persisted);
    expect(snap.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(snap.schemaVersion).toBe(6);

    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.playerRuleProfile?.civilGradeId).toBe(
      persisted.playerRuleProfile?.civilGradeId,
    );
    expect(parsed?.state.playerRuleProfile?.grantedRoyalTitleId).toBe('bey_2nd');

    // Legacy v5, v4, v3, and v2 snapshots are rejected cleanly per D-16
    expect(parseSaveSnapshot({ ...snap, schemaVersion: 5 })).toBeNull();
    expect(parseSaveSnapshot({ ...snap, schemaVersion: 4 })).toBeNull();
    expect(parseSaveSnapshot({ ...snap, schemaVersion: 3 })).toBeNull();
    expect(parseSaveSnapshot({ ...snap, schemaVersion: 2 })).toBeNull();
  });
});
