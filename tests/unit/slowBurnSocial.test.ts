import { describe, expect, it } from 'vitest';
import { getRelationship } from '../../src/sim/ledgers';
import {
  applySlowBurnInteraction,
  DAILY_SOCIAL_CAPS,
  deriveSocialTier,
  SOCIAL_TIER_META,
  type DailySocialGainEntry,
} from '../../src/sim/social';
import type { RelationshipRecord } from '../../src/sim/types';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';
import { useGameStore } from '../../src/store/gameStore';

describe('T-20: Slow-Burn Social Progression (D-15)', () => {
  it('derives SocialTier strictly from stored RelationshipRecord across all 5 tiers', () => {
    const base: RelationshipRecord = {
      fromId: 'nadia',
      toId: 'player',
      familiarity: 0,
      affection: 0,
      trust: 0,
      respect: 0,
      tags: [],
    };

    expect(deriveSocialTier(base)).toBe('stranger');
    expect(deriveSocialTier({ ...base, familiarity: 18 })).toBe('recognized');
    expect(deriveSocialTier({ ...base, familiarity: 40, trust: 12 })).toBe(
      'acquaintance'
    );
    expect(deriveSocialTier({ ...base, familiarity: 65, trust: 28 })).toBe(
      'neighbor_or_colleague'
    );
    expect(
      deriveSocialTier({ ...base, familiarity: 90, trust: 55, affection: 40 })
    ).toBe('confidant');
    expect(SOCIAL_TIER_META.stranger.register).toBe('formal_distant');
  });

  it('enforces daily impression caps so players cannot speedrun friendship on Day 1', () => {
    let relationships: RelationshipRecord[] = [];
    let dailyGains: DailySocialGainEntry[] = [];

    for (let i = 0; i < 8; i += 1) {
      const res = applySlowBurnInteraction(relationships, dailyGains, {
        day: 1,
        npcId: 'nadia',
        requestedFamiliarity: 5,
        requestedAffection: 5,
        requestedTrust: 4,
        requestedRespect: 3,
      });
      relationships = res.relationships;
      dailyGains = res.dailySocialGains;
    }

    const relDay1 = getRelationship(relationships, 'nadia', 'player');
    expect(relDay1.familiarity).toBe(DAILY_SOCIAL_CAPS.familiarity);
    expect(relDay1.trust).toBe(DAILY_SOCIAL_CAPS.trust);
    expect(relDay1.affection).toBe(DAILY_SOCIAL_CAPS.affection);
    expect(deriveSocialTier(relDay1)).toBe('stranger');

    // Next day resets the daily cap and allows natural progression to 'recognized'
    const day2Res = applySlowBurnInteraction(relationships, dailyGains, {
      day: 2,
      npcId: 'nadia',
      requestedFamiliarity: 8,
      requestedAffection: 2,
      requestedTrust: 3,
    });
    expect(day2Res.tierAfter).toBe('recognized');
  });

  it('persists dailySocialGains cleanly through Save Schema v2 round-trip', () => {
    const store = useGameStore.getState();
    store.talkToNpc('moallem_abdo');
    store.closeDialogue();

    const snap = buildSaveSnapshot(useGameStore.getState().getSimulationSnapshot());
    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.dailySocialGains.length).toBeGreaterThanOrEqual(1);
    expect(parsed?.state.dailySocialGains[0].npcId).toBe('moallem_abdo');
  });
});
