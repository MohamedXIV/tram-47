import { describe, expect, it } from 'vitest';
import { getRelationship, hasBelief } from '../../src/sim/ledgers';
import {
  buildNpcDailyPlan,
  simulateOffscreenWorldTick,
} from '../../src/sim/lifeMatrix';
import { useGameStore } from '../../src/store/gameStore';

describe('T-21: Non-Player-Centric Living World (LifeMatrix, D-16)', () => {
  it('builds independent rotating daily plans with offscreen and busy obligations', () => {
    const day1 = buildNpcDailyPlan('nadia', 1);
    const day2 = buildNpcDailyPlan('nadia', 2);

    expect(day1.personalGoal.en).not.toBe(day2.personalGoal.en);
    expect(day1.slots.work.availability).toBe('offscreen');
    expect(day1.slots.commute.availability).toBe('busy_brief');
  });

  it('simulates autonomous NPC-to-NPC interactions off-screen without player involvement', () => {
    const tick = simulateOffscreenWorldTick({
      day: 1,
      timeSlot: 'work',
      playerLocation: 'hara_room',
      events: [],
      beliefs: [],
      relationships: [],
    });

    expect(tick.generatedBeat).not.toBeNull();
    expect(tick.generatedBeat?.actors).toEqual(['amm_hassan', 'madame_amina']);
    expect(tick.events).toHaveLength(1);
    // Player was in hara_room while event happened on street -> NOT a witness!
    expect(tick.events[0].witnesses).not.toContain('player');
    expect(
      hasBelief(tick.beliefs, 'amm_hassan', 'staircase_lamp_repair_scheduled')
    ).toBe(true);
    expect(
      hasBelief(tick.beliefs, 'madame_amina', 'staircase_lamp_repair_scheduled')
    ).toBe(true);
    expect(
      hasBelief(tick.beliefs, 'player', 'staircase_lamp_repair_scheduled')
    ).toBe(false);

    const rel = getRelationship(tick.relationships, 'amm_hassan', 'madame_amina');
    expect(rel.familiarity).toBeGreaterThan(0);
    expect(rel.trust).toBeGreaterThan(0);
  });

  it('advances off-screen world events automatically when time advances in gameStore', () => {
    const initialCount = useGameStore.getState().events.length;
    useGameStore.getState().advanceTime();
    const afterEvents = useGameStore.getState().events;
    expect(afterEvents.length).toBeGreaterThan(initialCount);
    expect(
      afterEvents.some((e) => e.type === 'npc_autonomous_interaction')
    ).toBe(true);
  });
});
