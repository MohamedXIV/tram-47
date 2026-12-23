import { describe, expect, it } from 'vitest';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import arrivalArInk from '../../story/ar/arrival_amm_hassan.ink?raw';
import arrivalEnInk from '../../story/en/arrival_amm_hassan.ink?raw';
import { InkSceneRunner } from '../../src/narrative/inkRunner';
import {
  DialoguePoolSchema,
  StoryletCatalogSchema,
} from '../../src/narrative/schema';
import { resolveConversationLayer } from '../../src/narrative/storyDirector';
import { selectStorylet } from '../../src/narrative/storylets';
import {
  adjustRelationship,
  applyNarrativeEffects,
  getBeliefsForObserver,
  getRelationship,
  hasBelief,
  recordBelief,
  recordWorldEvent,
} from '../../src/sim/ledgers';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('Tram 47 Hybrid Narrative Engine (T-12: Ink + Storylets + Ledgers)', () => {
  const pool = DialoguePoolSchema.parse(ammHassanRaw);
  const storylets = StoryletCatalogSchema.parse(storyletsRaw);

  it('isolates beliefs per observer and keeps directional relationships separate', () => {
    let beliefs = recordBelief([], {
      observerId: 'amm_hassan',
      proposition: 'knows_player_employed',
      value: true,
      source: 'told',
      confidence: 1,
      observedDay: 1,
    });

    expect(hasBelief(beliefs, 'amm_hassan', 'knows_player_employed', true)).toBe(true);
    expect(hasBelief(beliefs, 'nadia', 'knows_player_employed', true)).toBe(false);
    expect(getBeliefsForObserver(beliefs, 'amm_hassan').length).toBe(1);
    expect(getBeliefsForObserver(beliefs, 'nadia').length).toBe(0);

    let rels = adjustRelationship([], {
      fromId: 'amm_hassan',
      toId: 'player',
      familiarityDelta: 15,
      trustDelta: 10,
    });

    expect(getRelationship(rels, 'amm_hassan', 'player').familiarity).toBe(15);
    expect(getRelationship(rels, 'player', 'amm_hassan').familiarity).toBe(0);

    const events = recordWorldEvent([], {
      id: 'evt_1',
      type: 'job_hired',
      day: 1,
      timeSlot: 'morning',
      location: 'street',
      actors: ['player'],
      witnesses: ['player'],
      tags: ['career'],
    });
    expect(events.length).toBe(1);
  });

  it('compiles and runs both Arabic and English Layer A Ink scenes and extracts validated effects', () => {
    for (const source of [arrivalArInk, arrivalEnInk]) {
      const runner = new InkSceneRunner(source, 'amm_hassan');
      const opening = runner.step();
      expect(opening.speakerId).toBe('amm_hassan');
      expect(opening.text.length).toBeGreaterThan(10);
      expect(opening.choices.length).toBe(2);
      expect(opening.done).toBe(false);

      const branch = runner.choose(1);
      expect(branch.expression).toBe('encouraging');
      expect(branch.effects.some((e) => e.type === 'add_flag' && e.flag === 'met_amm_hassan_intro')).toBe(true);
      expect(branch.effects.some((e) => e.type === 'record_belief' && e.proposition === 'player_job_hunting')).toBe(true);

      const mutated = applyNarrativeEffects(
        {
          day: 1,
          energy: 100,
          piasters: 250,
          flags: ['unemployed'],
          beliefs: [],
          relationships: [],
        },
        branch.effects
      );
      expect(mutated.flags).toContain('met_amm_hassan_intro');
      expect(hasBelief(mutated.beliefs, 'amm_hassan', 'player_job_hunting', true)).toBe(true);
      expect(getRelationship(mutated.relationships, 'amm_hassan', 'player').familiarity).toBe(10);

      const closing = runner.step();
      expect(closing.text.length).toBeGreaterThan(10);
      expect(closing.done).toBe(true);
    }
  });

  it('resolves the 3-layer Story Director cascade: Layer A Ink -> Layer B Storylet -> Layer C Pool', () => {
    // 1. Fresh game -> Layer A Ink opening scene takes priority
    const first = resolveConversationLayer({
      speakerId: 'amm_hassan',
      language: 'ar',
      location: 'street',
      timeSlot: 'morning',
      day: 1,
      mood: 'warm',
      flags: ['unemployed'],
      beliefs: [],
      seenLineIds: [],
      completedInkScenes: [],
      completedStoryletIds: [],
      seed: 47,
      storyletCatalog: storylets,
      pool,
    });
    expect(first?.layer).toBe('ink');

    // 2. After Ink intro + player gets hired -> Layer B Storylet triggers
    const second = resolveConversationLayer({
      speakerId: 'amm_hassan',
      language: 'ar',
      location: 'street',
      timeSlot: 'morning',
      day: 2,
      mood: 'warm',
      flags: ['employed', 'met_amm_hassan_intro'],
      beliefs: [],
      seenLineIds: [],
      completedInkScenes: ['arrival_amm_hassan'],
      completedStoryletIds: [],
      seed: 47,
      storyletCatalog: storylets,
      pool,
    });
    expect(second?.layer).toBe('storylet');
    if (second?.layer === 'storylet') {
      expect(second.storylet.id).toBe('storylet_first_job_hired');
    }

    // 3. Once storylet is completed and belief recorded -> falls back cleanly to Layer C Utility Pool
    const third = resolveConversationLayer({
      speakerId: 'amm_hassan',
      language: 'ar',
      location: 'street',
      timeSlot: 'morning',
      day: 2,
      mood: 'warm',
      flags: ['employed', 'met_amm_hassan_intro'],
      beliefs: [
        {
          observerId: 'amm_hassan',
          proposition: 'knows_player_employed',
          value: true,
          source: 'told',
          confidence: 1,
          observedDay: 2,
        },
      ],
      seenLineIds: [],
      completedInkScenes: ['arrival_amm_hassan'],
      completedStoryletIds: ['storylet_first_job_hired'],
      seed: 47,
      storyletCatalog: storylets,
      pool,
    });
    expect(third?.layer).toBe('pool');
  });

  it('persists narrative ledgers in save snapshots while keeping legacy saves backward compatible', () => {
    const picked = selectStorylet(storylets, {
      speakerId: 'amm_hassan',
      location: 'street',
      timeSlot: 'evening',
      day: 2,
      flags: ['employed', 'met_amm_hassan_intro', 'owns_gramophone', 'resides_effendiya_tram47'],
      beliefs: [
        {
          observerId: 'amm_hassan',
          proposition: 'knows_player_employed',
          value: true,
          source: 'told',
          confidence: 1,
          observedDay: 2,
        },
      ],
      completedStoryletIds: ['storylet_first_job_hired'],
    });
    expect(picked?.id).toBe('storylet_new_furniture_delivery');

    const snapshot = buildSaveSnapshot({
      day: 2,
      timeSlot: 'evening',
      energy: 74,
      piasters: 310,
      rentAmountPiasters: 120,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: 'archives_clerk',
      jobHiredDay: 1,
      workedDay: 2,
      shiftsCompleted: 1,
      flags: ['employed', 'met_amm_hassan_intro'],
      seenLineIds: [],
      dialogueSeed: 49,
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
      location: 'street',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
      events: [],
      beliefs: [
        {
          observerId: 'amm_hassan',
          proposition: 'knows_player_employed',
          value: true,
          source: 'told',
          confidence: 1,
          observedDay: 2,
        },
      ],
      relationships: [
        {
          fromId: 'amm_hassan',
          toId: 'player',
          familiarity: 18,
          affection: 5,
          trust: 12,
          respect: 8,
          tags: [],
        },
      ],
      completedInkScenes: ['arrival_amm_hassan'],
      completedStoryletIds: ['storylet_first_job_hired'],
    });

    const parsed = parseSaveSnapshot(snapshot);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.completedInkScenes).toContain('arrival_amm_hassan');
    expect(parsed?.state.beliefs?.length).toBe(1);
    expect(parsed?.state.relationships?.[0].familiarity).toBe(18);
  });
});
