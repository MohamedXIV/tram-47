import { beforeEach, describe, expect, it } from 'vitest';
import { isWorldInputLocked } from '../../src/sim/interactions';
import {
  DEFAULT_CAIRO_1947_RULE_PACK,
  createDefaultCharacterDraft,
  validateCharacterCreation,
} from '../../src/sim/rules';
import { useGameStore } from '../../src/store/gameStore';

describe('Character Creation & Rank Sheet UI State (T-25)', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.closeCharacterCreation();
    store.closeRankSheet();
    store.closeSettings();
    store.closeSaves();
  });

  it('locks world input when Character Creation or Rank Sheet is open and enforces mutual exclusivity', () => {
    const store = useGameStore.getState();
    expect(isWorldInputLocked(useGameStore.getState())).toBe(false);

    store.openCharacterCreation();
    expect(useGameStore.getState().characterCreationOpen).toBe(true);
    expect(useGameStore.getState().rankSheetOpen).toBe(false);
    expect(isWorldInputLocked(useGameStore.getState())).toBe(true);

    store.openRankSheet();
    expect(useGameStore.getState().characterCreationOpen).toBe(false);
    expect(useGameStore.getState().rankSheetOpen).toBe(true);
    expect(isWorldInputLocked(useGameStore.getState())).toBe(true);

    store.closeRankSheet();
    expect(isWorldInputLocked(useGameStore.getState())).toBe(false);
  });

  it('closes CharacterCreationModal on valid applyCharacterCreation and exposes updated RankSheet snapshot', () => {
    const store = useGameStore.getState();
    store.openCharacterCreation();

    const draft = createDefaultCharacterDraft(DEFAULT_CAIRO_1947_RULE_PACK);
    draft.name = 'فؤاد سليم';
    draft.credentialId = 'licence_law';
    draft.baseAttributes.presence = 5;
    draft.traits = ['dashing_presence', 'stranger_to_cairo'];

    const preview = validateCharacterCreation(draft, DEFAULT_CAIRO_1947_RULE_PACK);
    expect(preview.valid).toBe(true);
    expect(preview.unlockedAppearances.length).toBeGreaterThan(0);

    const applied = store.applyCharacterCreation(draft);
    expect(applied).toBe(true);
    expect(useGameStore.getState().characterCreationOpen).toBe(false);
    expect(useGameStore.getState().playerName).toBe('فؤاد سليم');

    const snapshot = useGameStore.getState().getPlayerRuleSnapshot();
    expect(snapshot.effectiveTitle.id).toBe('effendi');
    expect(snapshot.resolvedAttributes.presence.final).toBeGreaterThanOrEqual(7);
    expect(snapshot.unlockedAppearances.length).toBeGreaterThan(0);
  });
});
