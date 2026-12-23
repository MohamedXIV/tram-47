import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CAIRO_1947_RULE_PACK,
  SAMPLE_ALEXANDRIA_1947_MOD_PATCH,
  parseRulePackModJson,
  resolvePlayerVisuals,
} from '../../src/sim/rules';
import { useGameStore } from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('T-26 & T-27: Mod RulePack JSON Importer, Onboarding & Paper-Doll Cosmetics', () => {
  beforeEach(() => {
    useGameStore.getState().resetRulePackMods();
    useGameStore.getState().startNewGame(false);
  });

  it('rejects malformed JSON and schema-invalid RulePack patches gracefully', () => {
    const badSyntax = parseRulePackModJson('{ not valid json');
    expect(badSyntax.ok).toBe(false);

    const badSchema = parseRulePackModJson(JSON.stringify({ version: 1 }));
    expect(badSchema.ok).toBe(false);
  });

  it('loads, activates, removes, and resets a Mod RulePack JSON patch dynamically in gameStore', () => {
    const store = useGameStore.getState();
    expect(store.activeRulePack.packId).toBe(DEFAULT_CAIRO_1947_RULE_PACK.packId);

    const imported = store.importRulePackMod(
      JSON.stringify(SAMPLE_ALEXANDRIA_1947_MOD_PATCH),
    );
    expect(imported.ok).toBe(true);
    expect(imported.packId).toBe('mod_alexandria_1947');

    const afterMod = useGameStore.getState();
    expect(afterMod.activeRulePack.packId).toContain('mod_alexandria_1947');
    expect(
      afterMod.activeRulePack.credentials.some(
        (c) => c.id === 'diploma_engineering',
      ),
    ).toBe(true);
    expect(
      afterMod.activeRulePack.traits.some(
        (t) => t.id === 'alexandrian_cosmopolitan',
      ),
    ).toBe(true);
    expect(
      afterMod.activeRulePack.appearanceUnlocks.some(
        (a) => a.id === 'accessory_brass_monocle',
      ),
    ).toBe(true);

    // Apply character creation using the modded credential & trait
    const ok = useGameStore.getState().applyCharacterCreation({
      name: 'فريد الإسكندراني',
      credentialId: 'diploma_engineering',
      capitalTierId: 'rural_modest',
      baseAttributes: {
        intellect: 3,
        eloquence: 3,
        stewardship: 3,
        presence: 4,
      },
      traits: ['alexandrian_cosmopolitan'],
    });
    expect(ok).toBe(true);
    expect(useGameStore.getState().hasCompletedOnboarding).toBe(true);

    const snap = useGameStore.getState().getPlayerRuleSnapshot();
    expect(
      snap.unlockedAppearances.some((a) => a.id === 'accessory_brass_monocle'),
    ).toBe(true);
    expect(snap.resolvedVisuals.hasMonocle).toBe(true);

    // Removing the mod restores the canonical pack cleanly
    useGameStore.getState().removeRulePackMod('mod_alexandria_1947');
    expect(useGameStore.getState().activeRulePack.packId).toBe(
      DEFAULT_CAIRO_1947_RULE_PACK.packId,
    );
  });

  it('derives Paper-Doll & 3D visuals from unlocked/equipped appearances and persists them in saves', () => {
    const ok = useGameStore.getState().applyCharacterCreation({
      name: 'أنور باشا',
      credentialId: 'licence_law',
      capitalTierId: 'comfortable_savings',
      baseAttributes: {
        intellect: 3,
        eloquence: 3,
        stewardship: 2,
        presence: 5,
      },
      traits: ['dashing_presence', 'stranger_to_cairo', 'absent_minded'],
    });
    expect(ok).toBe(true);

    // High presence + dashing_presence unlocks film star hair & Soliman Pasha tailored suit
    const initialSnap = useGameStore.getState().getPlayerRuleSnapshot();
    expect(initialSnap.resolvedVisuals.headStyle).toBe('film_star');
    expect(initialSnap.resolvedVisuals.bodyStyle).toBe('soliman_tailored');

    // Equip Crisp Baladi Galabeya explicitly and verify live visual change
    const equippedGalabeya = useGameStore
      .getState()
      .equipAppearance('body', 'attire_baladi_crisp');
    expect(equippedGalabeya).toBe(true);
    const baladiSnap = useGameStore.getState().getPlayerRuleSnapshot();
    expect(baladiSnap.resolvedVisuals.bodyStyle).toBe('baladi_galabeya');
    expect(baladiSnap.resolvedVisuals.hatStyle).toBe('taqiya_baladi');

    // Reject equipping an item that is not unlocked
    const rejected = useGameStore
      .getState()
      .equipAppearance('accessory', 'accessory_silver_cane');
    expect(rejected).toBe(false);

    // Verify SaveSnapshot round-trips equippedAppearances & hasCompletedOnboarding
    const simState = useGameStore.getState().getSimulationSnapshot();
    const save = buildSaveSnapshot(simState);
    const parsed = parseSaveSnapshot(save);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.hasCompletedOnboarding).toBe(true);
    expect(
      parsed?.state.playerRuleProfile?.equippedAppearances?.body,
    ).toBe('attire_baladi_crisp');
  });

  it('startNewGame resets progression and opens Character Creation when requested', () => {
    useGameStore.getState().startNewGame(true);
    const state = useGameStore.getState();
    expect(state.day).toBe(1);
    expect(state.characterCreationOpen).toBe(true);
    expect(state.hasCompletedOnboarding).toBe(false);

    const fallbackVisuals = resolvePlayerVisuals(
      state.playerRuleProfile,
      state.getPlayerRuleSnapshot().unlockedAppearances,
    );
    expect(fallbackVisuals.visualKey.length).toBeGreaterThan(0);
  });
});
