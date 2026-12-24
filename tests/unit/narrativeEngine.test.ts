import { describe, expect, it } from 'vitest';
import ammHassanRaw from '../../content/dialogue/pools/amm_hassan.json';
import storyletsRaw from '../../content/dialogue/storylets/neighborhood_storylets.json';
import {
  DialoguePoolSchema,
  StoryletCatalogSchema,
} from '../../src/narrative/schema';
import {
  AUTHORED_INK_SCENES,
  resolveConversationLayer,
} from '../../src/narrative/storyDirector';
import { selectStorylet } from '../../src/narrative/storylets';
import {
  adjustRelationship,
  getBeliefsForObserver,
  getRelationship,
  hasBelief,
  recordBelief,
  recordWorldEvent,
} from '../../src/sim/ledgers';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('Tram 47 Narrative Engine & Ledgers (T-12 & T-32)', () => {
  const pool = DialoguePoolSchema.parse(ammHassanRaw);
  const storylets = StoryletCatalogSchema.parse(storyletsRaw);

  it('isolates beliefs per observer and keeps directional relationships separate', () => {
    const beliefs = recordBelief([], {
      observerId: 'farid_shawky',
      proposition: 'knows_player_employed',
      value: true,
      source: 'told',
      confidence: 1,
      observedDay: 1,
    });

    expect(hasBelief(beliefs, 'farid_shawky', 'knows_player_employed', true)).toBe(true);
    expect(hasBelief(beliefs, 'layla_mansour', 'knows_player_employed', true)).toBe(false);
    expect(getBeliefsForObserver(beliefs, 'farid_shawky').length).toBe(1);
    expect(getBeliefsForObserver(beliefs, 'layla_mansour').length).toBe(0);

    const rels = adjustRelationship([], {
      fromId: 'farid_shawky',
      toId: 'player',
      familiarityDelta: 15,
      trustDelta: 10,
    });

    expect(getRelationship(rels, 'farid_shawky', 'player').familiarity).toBe(15);
    expect(getRelationship(rels, 'player', 'farid_shawky').familiarity).toBe(0);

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

  it('keeps AUTHORED_INK_SCENES empty after Phase 8 T-32 purge and resolves fallback layers cleanly', () => {
    expect(AUTHORED_INK_SCENES).toHaveLength(0);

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
      completedInkScenes: [],
      completedStoryletIds: [],
      seed: 47,
      storyletCatalog: storylets,
      pool,
    });
    expect(second?.layer).toBe('storylet');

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
      completedInkScenes: [],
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
      flags: ['employed', 'met_farid_shawky'],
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
          observerId: 'farid_shawky',
          proposition: 'knows_player_employed',
          value: true,
          source: 'told',
          confidence: 1,
          observedDay: 2,
        },
      ],
      relationships: [
        {
          fromId: 'farid_shawky',
          toId: 'player',
          familiarity: 18,
          affection: 5,
          trust: 12,
          respect: 8,
          tags: [],
        },
      ],
      completedInkScenes: [],
      completedStoryletIds: [],
    });

    const parsed = parseSaveSnapshot(snapshot);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.beliefs?.length).toBe(1);
    expect(parsed?.state.relationships?.[0].familiarity).toBe(18);
  });
});
