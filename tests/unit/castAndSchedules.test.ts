import { describe, expect, it } from 'vitest';
import madameAminaRaw from '../../content/dialogue/pools/madame_amina.json';
import nadiaRaw from '../../content/dialogue/pools/nadia.json';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import meetNadiaArInk from '../../story/ar/meet_nadia_tram.ink?raw';
import meetNadiaEnInk from '../../story/en/meet_nadia_tram.ink?raw';
import { InkSceneRunner } from '../../src/narrative/inkRunner';
import {
  DialoguePoolSchema,
  StoryletCatalogSchema,
} from '../../src/narrative/schema';
import { resolveConversationLayer } from '../../src/narrative/storyDirector';
import { evaluateInteractionGate } from '../../src/sim/interactions';
import { getNpcPresenceAtTime, getNpcsInLocation } from '../../src/sim/schedules';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('Tram 47 Staircase Hub & Living Cast Schedules (T-13)', () => {
  const aminaPool = DialoguePoolSchema.parse(madameAminaRaw);
  const nadiaPool = DialoguePoolSchema.parse(nadiaRaw);
  const storylets = StoryletCatalogSchema.parse(storyletsRaw);

  it('validates bilingual dialogue pools for Madame Amina and Nadia', () => {
    expect(aminaPool.entries.length).toBeGreaterThanOrEqual(4);
    expect(nadiaPool.entries.length).toBeGreaterThanOrEqual(4);
  });

  it('enforces daily NPC schedules across street and staircase and rejects absent NPCs', () => {
    // Morning: Nadia is at street Tram 47 stop; Madame Amina is on the staircase
    expect(getNpcPresenceAtTime('nadia', 'morning')?.location).toBe('street');
    expect(getNpcPresenceAtTime('madame_amina', 'morning')?.location).toBe('staircase');

    // Evening: both Madame Amina and Nadia are on the staircase
    const eveningStair = getNpcsInLocation('staircase', 'evening').map((n) => n.npcId);
    expect(eveningStair).toContain('madame_amina');
    expect(eveningStair).toContain('nadia');

    // Night: Nadia is home resting -> interaction gate denies with not_present
    const nadiaAtNight = evaluateInteractionGate({
      interactableId: 'nadia',
      playerLocation: 'street',
      playerPosition: { x: -4.8, z: 0.4 },
      timeSlot: 'night',
      locked: false,
    });
    expect(nadiaAtNight.allowed).toBe(false);
    if (!nadiaAtNight.allowed) {
      expect(nadiaAtNight.reason).toBe('not_present');
    }

    // Morning in range on street -> allowed
    const nadiaMorning = evaluateInteractionGate({
      interactableId: 'nadia',
      playerLocation: 'street',
      playerPosition: { x: -4.7, z: 0.4 },
      timeSlot: 'morning',
      locked: false,
    });
    expect(nadiaMorning.allowed).toBe(true);
  });

  it('compiles and runs both Arabic and English Layer A Ink scenes for Nadia and routes Storylets', () => {
    for (const source of [meetNadiaArInk, meetNadiaEnInk]) {
      const runner = new InkSceneRunner(source, 'nadia');
      const open = runner.step();
      expect(open.speakerId).toBe('nadia');
      expect(open.choices.length).toBe(2);

      const branch = runner.choose(0);
      expect(branch.effects.some((e) => e.type === 'add_flag' && e.flag === 'met_nadia')).toBe(true);

      const close = runner.step();
      expect(close.done).toBe(true);
    }

    // Madame Amina first staircase encounter -> Layer B welcome tea storylet
    const aminaConv = resolveConversationLayer({
      speakerId: 'madame_amina',
      language: 'ar',
      location: 'staircase',
      timeSlot: 'morning',
      day: 1,
      mood: 'warm',
      flags: ['unemployed', 'resides_effendiya_tram47'],
      beliefs: [],
      seenLineIds: [],
      completedInkScenes: [],
      completedStoryletIds: [],
      seed: 47,
      storyletCatalog: storylets,
      pool: aminaPool,
    });
    expect(aminaConv?.layer).toBe('storylet');
    if (aminaConv?.layer === 'storylet') {
      expect(aminaConv.storylet.id).toBe('storylet_amina_welcome_tea');
    }
  });

  it('persists staircase location cleanly in save snapshots', () => {
    const snap = buildSaveSnapshot({
      day: 2,
      timeSlot: 'evening',
      energy: 82,
      piasters: 290,
      rentAmountPiasters: 120,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: 'archives_clerk',
      jobHiredDay: 1,
      workedDay: 2,
      shiftsCompleted: 1,
      flags: ['employed', 'met_nadia', 'met_madame_amina'],
      seenLineIds: [],
      dialogueSeed: 50,
      propertyPortfolio: {
        primaryResidenceId: 'hara_rooftop_room',
        holdings: [
          {
            propertyId: 'hara_rooftop_room',
            tenure: 'leased',
            acquiredDay: 1,
            weeklyRentOutPiasters: 30,
            subletTenant: null,
            commercialOps: null,
          },
        ],
        lastWeeklySettlementDay: 1,
      },
      lastReadPaperDay: 2,
      location: 'staircase',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
    });

    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.location).toBe('staircase');
  });
});
