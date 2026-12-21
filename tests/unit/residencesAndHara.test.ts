import { describe, expect, it } from 'vitest';
import { resolveConversationLayer } from '../../src/narrative/storyDirector';
import { evaluateInteractionGate } from '../../src/sim/interactions';
import {
  applyResidenceFlags,
  DEFAULT_STARTING_RESIDENCE_ID,
  evaluateResidenceMove,
  getNextResidenceTier,
  RESIDENCE_REGISTRY,
} from '../../src/sim/residences';
import { getNpcsInLocation } from '../../src/sim/schedules';
import {
  moallemAbdoPool,
  neighborhoodStorylets,
} from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe("T-14b: Multi-Tier Residence Architecture & Act 1 Hara Sha'biya", () => {
  it('defines 3 ordered social mobility tiers starting in Hara Sha’biya', () => {
    expect(RESIDENCE_REGISTRY.length).toBeGreaterThanOrEqual(3);
    expect(DEFAULT_STARTING_RESIDENCE_ID).toBe('hara_room');
    const next = getNextResidenceTier('hara_room');
    expect(next?.id).toBe('effendiya_apt');
    const top = getNextResidenceTier('effendiya_apt');
    expect(top?.id).toBe('zamalek_villa');
  });

  it('enforces move-in deposits and swaps district flags cleanly', () => {
    const blocked = evaluateResidenceMove({
      currentResidenceId: 'hara_room',
      targetResidenceId: 'effendiya_apt',
      piasters: 50,
    });
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.reason).toBe('insufficient_funds');

    const ok = evaluateResidenceMove({
      currentResidenceId: 'hara_room',
      targetResidenceId: 'effendiya_apt',
      piasters: 200,
    });
    expect(ok.allowed).toBe(true);

    const flags = applyResidenceFlags(
      ['unemployed', 'resides_hara_room'],
      'zamalek_villa'
    );
    expect(flags).not.toContain('resides_hara_room');
    expect(flags).toContain('resides_zamalek_villa');
    expect(flags).toContain('moved_to_effendiya');
    expect(flags).toContain('moved_to_villa');
  });

  it('places Moallem Abdo and Umm Ibrahim on canonical Hara Alley schedules', () => {
    const morningNpcs = getNpcsInLocation('hara_alley', 'morning').map(
      (n) => n.npcId
    );
    expect(morningNpcs).toContain('moallem_abdo');
    expect(morningNpcs).toContain('umm_ibrahim');

    const nightGate = evaluateInteractionGate({
      interactableId: 'umm_ibrahim',
      playerLocation: 'hara_alley',
      playerPosition: { x: -3.2, z: 0.85 },
      timeSlot: 'night',
      locked: false,
    });
    expect(nightGate.allowed).toBe(false);
    if (!nightGate.allowed) expect(nightGate.reason).toBe('not_present');
  });

  it('resolves bilingual Layer A countryside-arrival Ink scene with Moallem Abdo', () => {
    const res = resolveConversationLayer({
      speakerId: 'moallem_abdo',
      language: 'ar',
      location: 'hara_alley',
      timeSlot: 'morning',
      day: 1,
      mood: 'warm',
      flags: ['unemployed', 'countryside_newcomer'],
      beliefs: [],
      seenLineIds: [],
      completedInkScenes: [],
      completedStoryletIds: [],
      seed: 47,
      storyletCatalog: neighborhoodStorylets,
      pool: moallemAbdoPool,
    });
    expect(res?.layer).toBe('ink');
    if (res && res.layer === 'ink') {
      const step = res.runner.step();
      expect(step.speakerId).toBe('moallem_abdo');
      expect(step.choices.length).toBe(2);
    }
  });

  it('persists currentResidenceId and remains backward-compatible with legacy saves', () => {
    const snap = buildSaveSnapshot({
      day: 2,
      timeSlot: 'morning',
      energy: 95,
      piasters: 180,
      rentAmountPiasters: 30,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: null,
      jobHiredDay: null,
      workedDay: 0,
      shiftsCompleted: 0,
      flags: ['unemployed', 'resides_hara_room'],
      seenLineIds: [],
      dialogueSeed: 47,
      lastReadPaperDay: 1,
      currentResidenceId: 'hara_room',
      location: 'hara_alley',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
    });
    const parsed = parseSaveSnapshot(snap);
    expect(parsed?.state.currentResidenceId).toBe('hara_room');
    expect(parsed?.state.location).toBe('hara_alley');
  });
});
