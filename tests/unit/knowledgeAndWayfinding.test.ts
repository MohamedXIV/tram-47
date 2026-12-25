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
import { getNpcPresenceAtTime } from '../../src/sim/schedules';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('T-18 & T-32 (D-13 & D-15): Symmetric Knowledge Fog-of-War & Diegetic Wayfinding', () => {
  it('hides NPC names behind observable descriptors until introduced and keeps player/NPC knowledge symmetric', () => {
    let ledger = createInitialKnowledgeLedger();

    expect(knowsFact(ledger, 'player', 'farid_shawky', 'name')).toBe(false);
    expect(knowsFact(ledger, 'farid_shawky', 'player', 'name')).toBe(false);
    expect(resolveSpeakerDisplayName('farid_shawky', 'ar', ledger)).toBe(
      'أفندي وسيم يحمل لفافة رسوم معمارية'
    );
    expect(resolveSpeakerDisplayName('farid_shawky', 'en', ledger)).toBe(
      'Well-Tailored Effendi Carrying Architectural Rolls'
    );
    expect(resolveNpcInteractLabel('ostaz_kamal', 'ar', ledger)).toBe(
      'كلم صاحب الكتب عند القهوة'
    );

    ledger = recordKnowledge(ledger, {
      knowerId: 'player',
      subjectId: 'farid_shawky',
      factKind: 'name',
      value: 'farid_shawky',
      source: 'introduced',
      learnedDay: 1,
    });
    expect(resolveSpeakerDisplayName('farid_shawky', 'ar', ledger)).toContain(
      'فريد شوقي'
    );
    expect(resolveSpeakerDisplayName('layla_mansour', 'ar', ledger)).toBe(
      'آنسة أنيقة تحمل مفكرة صحفية'
    );
    expect(knowsFact(ledger, 'farid_shawky', 'player', 'occupation')).toBe(false);
  });

  it('enforces monotonic 4-stage epistemic place progression and honest "I don\'t know" NPC replies', () => {
    let ledger = createInitialKnowledgeLedger();
    expect(getPlaceStage(ledger, 'player', 'hara_alley')).toBe('visited');
    expect(getPlaceStage(ledger, 'player', 'office_archives')).toBe('unknown');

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

    // Asking Sitt Neamat (stays in Sayeda Zeinab) -> honest "I don't know"
    const neamatReply = askNpcAboutPlace({
      ledger,
      npcId: 'sitt_neamat',
      placeId: 'office_archives',
      day: 1,
    });
    expect(neamatReply.outcome).toBe('does_not_know');
    expect(getPlaceStage(neamatReply.nextLedger, 'player', 'office_archives')).toBe(
      'heard_clue'
    );

    // Asking Ostaz Kamal -> knows which tram to take (heard_clue -> knows_transit)
    const kamalTransit = askNpcAboutPlace({
      ledger: neamatReply.nextLedger,
      npcId: 'ostaz_kamal',
      placeId: 'office_archives',
      day: 1,
    });
    expect(kamalTransit.outcome).toBe('learned_transit');
    expect(kamalTransit.newStage).toBe('knows_transit');

    // Asking Ostaz Kamal again for exact downtown side street -> honestly admits he only knows the tram
    const kamalLocal = askNpcAboutPlace({
      ledger: kamalTransit.nextLedger,
      npcId: 'ostaz_kamal',
      placeId: 'office_archives',
      day: 1,
    });
    expect(kamalLocal.outcome).toBe('does_not_know');
    expect(kamalLocal.newStage).toBe('knows_transit');

    // Asking Layla Mansour (daily downtown Tram 47 commuter) -> learns local street directions!
    const laylaLocal = askNpcAboutPlace({
      ledger: kamalLocal.nextLedger,
      npcId: 'layla_mansour',
      placeId: 'office_archives',
      day: 1,
    });
    expect(laylaLocal.outcome).toBe('learned_local_direction');
    expect(laylaLocal.newStage).toBe('knows_local_direction');

    const visitedLedger = advancePlaceStage(
      laylaLocal.nextLedger,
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
    const faridPos = getNpcPresenceAtTime('farid_shawky', 'morning')!.position;
    useGameStore.setState({
      day: 1,
      timeSlot: 'morning',
      location: 'street',
      playerPosition: faridPos,
      activeJobId: null,
      workedDay: 0,
      officeOpen: false,
      activeDialogue: null,
      propertyPortfolio: freshPortfolio,
      knowledgeLedger: createInitialKnowledgeLedger(),
    });

    useGameStore.getState().applyForJob('archives_clerk');
    expect(
      getPlaceStage(
        useGameStore.getState().knowledgeLedger,
        'player',
        'office_archives'
      )
    ).toBe('heard_clue');

    useGameStore.getState().openOffice();
    expect(useGameStore.getState().officeOpen).toBe(false);

    useGameStore.getState().talkToNpc('farid_shawky');
    const inquiry = useGameStore
      .getState()
      .askCurrentNpcAboutPlace('office_archives');
    expect(inquiry?.outcome).toBe('learned_transit');
    useGameStore.getState().closeDialogue();

    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'farid_shawky',
        'player',
        'name'
      )
    ).toBe(false);

    useGameStore.getState().talkToNpc('farid_shawky');
    expect(useGameStore.getState().introduceSelfToCurrentNpc()).toBe(true);
    useGameStore.getState().closeDialogue();
    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'player',
        'farid_shawky',
        'name'
      )
    ).toBe(true);
    expect(
      knowsFact(
        useGameStore.getState().knowledgeLedger,
        'farid_shawky',
        'player',
        'name'
      )
    ).toBe(true);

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
