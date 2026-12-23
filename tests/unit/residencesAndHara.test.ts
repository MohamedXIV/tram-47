import { describe, expect, it } from 'vitest';
import { resolveConversationLayer } from '../../src/narrative/storyDirector';
import { evaluateInteractionGate } from '../../src/sim/interactions';
import {
  createInitialPropertyPortfolio,
  DEFAULT_STARTING_PROPERTY_ID,
  deriveDistrictFlagsForProperty,
  getPropertyById,
  leasePropertyUnit,
} from '../../src/sim/propertyMarket';
import { getNpcsInLocation } from '../../src/sim/schedules';
import {
  npcDialoguePools,
  neighborhoodStorylets,
  propertyCatalog,
} from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe("Hara Sha'biya Arrival & Dynamic Property Progression", () => {
  it('starts dynamically in a budget Sayeda Zeinab rooftop room from the 16-unit catalog', () => {
    expect(propertyCatalog.length).toBeGreaterThanOrEqual(15);
    const portfolio = createInitialPropertyPortfolio(
      propertyCatalog,
      DEFAULT_STARTING_PROPERTY_ID
    );
    expect(portfolio.primaryResidenceId).toBe('hara_rooftop_room');
    const starter = getPropertyById(propertyCatalog, portfolio.primaryResidenceId);
    expect(starter?.districtId).toBe('sayeda_zeinab');
  });

  it('enforces move-in deposits and swaps district flags cleanly via composed properties', () => {
    const portfolio = createInitialPropertyPortfolio(propertyCatalog);

    const blocked = leasePropertyUnit({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'effendiya_second_floor',
      piasters: 50,
      day: 1,
      setAsPrimary: true,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('insufficient_funds');

    const ok = leasePropertyUnit({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'effendiya_second_floor',
      piasters: 200,
      day: 1,
      setAsPrimary: true,
    });
    expect(ok.allowed).toBe(true);

    const villa = getPropertyById(propertyCatalog, 'zamalek_jasmine_villa')!;
    const flags = deriveDistrictFlagsForProperty(
      ['unemployed', 'resides_sayeda_zeinab'],
      villa
    );
    expect(flags).not.toContain('resides_sayeda_zeinab');
    expect(flags).toContain('resides_garden_city_zamalek');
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
      pool: npcDialoguePools.moallem_abdo,
    });
    expect(res?.layer).toBe('ink');
    if (res && res.layer === 'ink') {
      const step = res.runner.step();
      expect(step.speakerId).toBe('moallem_abdo');
      expect(step.choices.length).toBe(2);
    }
  });

  it('persists propertyPortfolio cleanly in v2 saves', () => {
    const portfolio = createInitialPropertyPortfolio(propertyCatalog);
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
      flags: ['unemployed', 'resides_sayeda_zeinab'],
      seenLineIds: [],
      dialogueSeed: 47,
      lastReadPaperDay: 1,
      propertyPortfolio: portfolio,
      location: 'hara_alley',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
    });
    const parsed = parseSaveSnapshot(snap);
    expect(parsed?.state.propertyPortfolio.primaryResidenceId).toBe(
      'hara_rooftop_room'
    );
    expect(parsed?.state.location).toBe('hara_alley');
  });
});
