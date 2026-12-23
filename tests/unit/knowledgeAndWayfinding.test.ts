import { describe, expect, it } from 'vitest';
import {
  advancePlaceStage,
  askNpcAboutPlace,
  createInitialKnowledgeLedger,
  getInquirablePlacesForPlayer,
  getPlaceStage,
  knowsFact,
  recordKnowledge,
  resolveNpcInteractLabel,
  resolveSpeakerDisplayName,
} from '../../src/sim/knowledge';
import { createInitialPropertyPortfolio } from '../../src/sim/propertyMarket';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('T-18 (D-13 & D-15): Symmetric Knowledge Fog-of-War & Diegetic Wayfinding', () => {
  it('hides NPC names behind observable descriptors until introduced and keeps player/NPC knowledge symmetric', () => {
    let ledger = createInitialKnowledgeLedger();

    // Before introduction: neither side knows the other's name
    expect(knowsFact(ledger, 'player', 'amm_hassan', 'name')).toBe(false);
    expect(knowsFact(ledger, 'amm_hassan', 'player', 'name')).toBe(false);
    expect(resolveSpeakerDisplayName('amm_hassan', 'ar', ledger)).toBe('البواب');
    expect(resolveSpeakerDisplayName('amm_hassan', 'en', ledger)).toBe(
      'The Doorman'
    );
    expect(resolveNpcInteractLabel('moallem_abdo', 'ar', ledger)).toBe(
      'كلم صاحب القهوة'
    );

    // After player learns Amm Hassan's name (symmetric isolation: Nadia still unknown)
    ledger = recordKnowledge(ledger, {
      knowerId: 'player',
      subjectId: 'amm_hassan',
      factKind: 'name',
      value: 'amm_hassan',
      source: 'introduced',
      learnedDay: 1,
    });
    expect(resolveSpeakerDisplayName('amm_hassan', 'ar', ledger)).toContain(
      'عم حسن'
    );
    expect(resolveSpeakerDisplayName('nadia', 'ar', ledger)).toBe(
      'آنسة بشنطة جلد'
    );
    expect(knowsFact(ledger, 'amm_hassan', 'player', 'occupation')).toBe(false);
  });

  it('enforces monotonic 4-stage epistemic place progression and honest "I don\'t know" NPC replies', () => {
    let ledger = createInitialKnowledgeLedger();
    expect(getPlaceStage(ledger, 'player', 'hara_alley')).toBe('visited');
    expect(getPlaceStage(ledger, 'player', 'office_archives')).toBe('unknown');

    // Step 1: Read job ad in newspaper -> heard_clue
    ledger = advancePlaceStage(
      ledger,
      'player',
      'office_archives',
      'heard_clue',
      'newspaper',
      1
    );
    expect(getPlaceStage(ledger, 'player', 'office_archives')).toBe(
      'heard_clue'
    );
    expect(
      getInquirablePlacesForPlayer(ledger).some((p) => p.id === 'office_archives')
    ).toBe(true);

    // Asking Umm Ibrahim (who stays in Sayeda Zeinab) -> honest "I don't know"
    const ummReply = askNpcAboutPlace({
      ledger,
      npcId: 'umm_ibrahim',
      placeId: 'office_archives',
      day: 1,
    });
    expect(ummReply.outcome).toBe('does_not_know');
    expect(getPlaceStage(ummReply.nextLedger, 'player', 'office_archives')).toBe(
      'heard_clue'
    );

    // Asking Moallem Abdo -> knows which tram to take (heard_clue -> knows_transit)
    const abdoTransit = askNpcAboutPlace({
      ledger: ummReply.nextLedger,
      npcId: 'moallem_abdo',
      placeId: 'office_archives',
      day: 1,
    });
    expect(abdoTransit.outcome).toBe('learned_transit');
    expect(abdoTransit.newStage).toBe('knows_transit');

    // Asking Moallem Abdo again for exact downtown side street -> honestly admits he only knows the tram
    const abdoLocal = askNpcAboutPlace({
      ledger: abdoTransit.nextLedger,
      npcId: 'moallem_abdo',
      placeId: 'office_archives',
      day: 1,
    });
    expect(abdoLocal.outcome).toBe('does_not_know');
    expect(abdoLocal.newStage).toBe('knows_transit');

    // Asking Nadia (daily downtown Tram 47 commuter) -> learns local street directions!
    const nadiaLocal = askNpcAboutPlace({
      ledger: abdoLocal.nextLedger,
      npcId: 'nadia',
      placeId: 'office_archives',
      day: 1,
    });
    expect(nadiaLocal.outcome).toBe('learned_local_direction');
    expect(nadiaLocal.newStage).toBe('knows_local_direction');

    // Visiting marks it visited, and earlier clues never downgrade visited
    const visitedLedger = advancePlaceStage(
      nadiaLocal.nextLedger,
      'player',
      'office_archives',
      'visited',
      'visited',
      2
    );
    const noDowngrade = advancePlaceStage(
      visitedLedger,
      'player',
      'office_archives',
      'heard_clue',
      'newspaper',
      3
    );
    expect(getPlaceStage(noDowngrade, 'player', 'office_archives')).toBe(
      'visited'
    );
  });

  it('gates Tram 47 work commute in useGameStore until player asks someone for transit directions', () => {
    const freshPortfolio = createInitialPropertyPortfolio(propertyCatalog);
    useGameStore.setState({
      day: 1,
      timeSlot: 'morning',
      location: 'street',
      activeJobId: null,
      workedDay: 0,
      officeOpen: false,
      activeDialogue: null,
      propertyPortfolio: freshPortfolio,
      knowledgeLedger: createInitialKnowledgeLedger(),
    });

    // Apply for Archives Clerk from newspaper -> only gets heard_clue
    useGameStore.getState().applyForJob('archives_clerk');
    expect(
      getPlaceStage(
        useGameStore.getState().knowledgeLedger,
        'player',
        'office_archives'
      )
    ).toBe('heard_clue');

    // Trying to openOffice before asking transit -> blocked cleanly with warning
    useGameStore.getState().openOffice();
    expect(useGameStore.getState().officeOpen).toBe(false);

    // Talk to Amm Hassan and ask directions to office_archives -> learns transit
    useGameStore.getState().talkToNpc('amm_hassan');
    const inquiry = useGameStore
      .getState()
      .askCurrentNpcAboutPlace('office_archives');
    expect(inquiry?.outcome).toBe('learned_transit');
    useGameStore.getState().closeDialogue();

    // T-28: Closing dialogue without explicit introduction does NOT leak the player's name
    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'amm_hassan',
        'player',
        'name'
      )
    ).toBe(false);

    // Explicitly introducing oneself records mutual name knowledge
    useGameStore.getState().talkToNpc('amm_hassan');
    expect(useGameStore.getState().introduceSelfToCurrentNpc()).toBe(true);
    useGameStore.getState().closeDialogue();
    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'player',
        'amm_hassan',
        'name'
      )
    ).toBe(true);
    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'amm_hassan',
        'player',
        'name'
      )
    ).toBe(true);

    // Now boarding Tram 47 to work succeeds!
    useGameStore.getState().openOffice();
    expect(useGameStore.getState().officeOpen).toBe(true);
  });

  it('persists knowledgeLedger cleanly in v2 save snapshots', () => {
    const ledger = advancePlaceStage(
      createInitialKnowledgeLedger(),
      'player',
      'office_press',
      'knows_transit',
      'told_by_npc',
      2
    );
    const snap = buildSaveSnapshot({
      day: 2,
      timeSlot: 'morning',
      energy: 95,
      piasters: 200,
      rentAmountPiasters: 30,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: 'copy_editor',
      jobHiredDay: 1,
      workedDay: 0,
      shiftsCompleted: 0,
      flags: ['employed', 'job_copy_editor'],
      seenLineIds: [],
      dialogueSeed: 47,
      lastReadPaperDay: 1,
      propertyPortfolio: createInitialPropertyPortfolio(propertyCatalog),
      location: 'hara_alley',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
      knowledgeLedger: ledger,
    });
    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(
      getPlaceStage(
        parsed?.state.knowledgeLedger ?? [],
        'player',
        'office_press'
      )
    ).toBe('knows_transit');
  });
});
