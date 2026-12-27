import { describe, expect, it } from 'vitest';
import { generateBackgroundNpcsForLocation } from '../../src/sim/cast';
import {
  getInteractableById,
  getNearbyTargetsSignature,
  isWorldInputLocked,
  isWorldSimulationPaused,
  rankNearbyInteractionTargets,
} from '../../src/sim/interactions';
import { useGameStore } from '../../src/store/gameStore';
import {
  getGraphemeDelayMs,
  segmentGraphemes,
} from '../../src/ui/useVnTypewriter';

describe('Live world during dialogue, dual E/F targeting & VN reveal', () => {
  it('separates player input lock from world simulation pause during activeDialogue', () => {
    const baseState = {
      activeDialogue: {
        speakerId: 'neamat',
        lineId: 'test_line',
        text: { ar: 'أهلاً يا بني.', en: 'Welcome, my son.' },
        expression: 'smile_warm' as const,
        channel: 'in_person' as const,
      },
      newspaperOpen: false,
      officeOpen: false,
      shopOpen: false,
      shopfrontOpen: false,
      savesOpen: false,
      settingsOpen: false,
      mainMenuOpen: false,
      creationStudioOpen: false,
      barberSalonOpen: false,
      characterCreationOpen: false,
      rankSheetOpen: false,
      transitMapOpen: false,
    };

    // During dialogue: player controls are locked, but the world keeps ticking!
    expect(isWorldInputLocked(baseState)).toBe(true);
    expect(isWorldSimulationPaused(baseState)).toBe(false);

    // During full modals (newspaper, shop, settings): BOTH input and world simulation pause.
    expect(
      isWorldSimulationPaused({ ...baseState, activeDialogue: null, newspaperOpen: true })
    ).toBe(true);
    expect(
      isWorldSimulationPaused({ ...baseState, activeDialogue: null, shopOpen: true })
    ).toBe(true);
    expect(
      isWorldSimulationPaused({ ...baseState, activeDialogue: null, mainMenuOpen: true })
    ).toBe(true);
  });

  it('keeps time advancing during dialogue, freezes ONLY the conversing NPC, and politely excuses them when their schedule moves them away', () => {
    const store = useGameStore.getState();
    store.startNewGame(false);

    // Layla Mansour is scheduled on 'street' during 420..540 and departs to 'venue_office_press' at 540
    useGameStore.setState({
      language: 'ar',
      location: 'street',
      day: 1,
      minuteOfDay: 450,
      timeSlot: 'morning',
      timeScale: 1,
      activeDialogue: {
        speakerId: 'layla_mansour',
        lineId: 'test_chat',
        text: { ar: 'صباح الخير يا أستاذ.', en: 'Good morning, sir.' },
        expression: 'smile_warm',
        channel: 'in_person',
      },
    });

    const beforeMinute = useGameStore.getState().minuteOfDay;
    const beforeLayla = useGameStore.getState().npcRuntimeStates.layla_mansour;

    // Tick 1 real second -> minuteOfDay MUST advance even though activeDialogue is open
    useGameStore.getState().tickRealTimeClock(1.0);

    const midState = useGameStore.getState();
    expect(midState.minuteOfDay).toBeGreaterThan(beforeMinute);
    // Dialogue remains open while Layla is still scheduled on 'street'
    expect(midState.activeDialogue?.speakerId).toBe('layla_mansour');
    // Layla stays held in place while talking
    expect(beforeLayla).toBeDefined();
    expect(midState.npcRuntimeStates.layla_mansour?.position).toEqual(
      beforeLayla.position
    );
    expect(midState.npcRuntimeStates.layla_mansour?.targetPosition).toEqual(
      beforeLayla.position
    );

    // Advance right before 540 (9:00 AM) and tick across the schedule boundary so Layla departs for venue_office_press
    useGameStore.setState({
      minuteOfDay: 539,
      timeSlot: 'morning',
      timeScale: 3,
      activeDialogue: {
        speakerId: 'layla_mansour',
        lineId: 'test_chat_2',
        text: { ar: 'الشارع زحمة الصبح.', en: 'The street is lively this morning.' },
        expression: 'smile_warm',
        channel: 'in_person',
      },
    });

    for (let i = 0; i < 6; i += 1) {
      useGameStore.getState().tickRealTimeClock(1.0);
      if (!useGameStore.getState().activeDialogue) break;
    }

    const afterDeparture = useGameStore.getState();
    expect(afterDeparture.npcRuntimeStates.layla_mansour?.location).toBe(
      'venue_office_press'
    );
    expect(afterDeparture.activeDialogue).toBeNull();
    expect(afterDeparture.statusNotice?.text).toContain('أستأذنك');
  });

  it('ranks simultaneous overlapping targets into Slot 0 (E) and Slot 1 (F) when an NPC stands in front of a door', () => {
    // Derive exact door coordinate from registry and place Ostaz Kamal directly in front of it
    const door = getInteractableById('hara_pension_door', undefined, 'morning', 1, 450);
    expect(door).toBeDefined();
    const doorPos = door!.position;

    const targets = rankNearbyInteractionTargets({
      location: 'hara_alley',
      playerPosition: { x: doorPos.x, z: doorPos.z - 0.1 },
      timeSlot: 'morning',
      day: 1,
      minuteOfDay: 450,
      liveNpcPositions: {
        ostaz_kamal: { x: doorPos.x, z: doorPos.z - 0.05 },
      },
      maxCount: 2,
    });

    expect(targets.length).toBe(2);
    // Foreground NPC takes Slot 0 (E), doorway behind them remains immediately accessible on Slot 1 (F)!
    expect(targets[0].kind).toBe('interactable');
    if (targets[0].kind === 'interactable') {
      expect(targets[0].id).toBe('ostaz_kamal');
      expect(targets[0].isNpc).toBe(true);
    }
    expect(targets[1].kind).toBe('interactable');
    if (targets[1].kind === 'interactable') {
      expect(targets[1].id).toBe('hara_pension_door');
      expect(targets[1].isNpc).toBe(false);
    }

    expect(getNearbyTargetsSignature(targets)).toBe(
      'i:ostaz_kamal|i:hara_pension_door'
    );
  });

  it('ranks an in-range passerby alongside a nearby doorway so both E and F work simultaneously', () => {
    const passersby = generateBackgroundNpcsForLocation(1, 'morning', 'hara_alley', 1);
    expect(passersby.length).toBeGreaterThan(0);
    const passerby = passersby[0];

    const targets = rankNearbyInteractionTargets({
      location: 'hara_alley',
      playerPosition: { x: 1.5, z: 0.8 },
      timeSlot: 'morning',
      day: 1,
      minuteOfDay: 450,
      // Move neamat away so only the doorway + passerby overlap
      liveNpcPositions: {
        neamat: { x: -4.5, z: 0.8 },
      },
      nearbyPasserby: {
        actor: passerby,
        distance: 0.3,
      },
      maxCount: 2,
    });

    expect(targets.length).toBe(2);
    const kinds = targets.map((t) => t.kind);
    expect(kinds).toContain('interactable');
    expect(kinds).toContain('passerby');
    expect(getNearbyTargetsSignature(targets)).toContain(`p:${passerby.id}`);
  });

  it('segments Arabic diacritics and English punctuation cleanly for VN typewriter reveal', () => {
    const arabicWithTashkeel = 'أَهْلاً يَا بُنَيَّ، نَوَّرْتَ الحَارَة!';
    const segments = segmentGraphemes(arabicWithTashkeel);

    // Must never split combining diacritics into standalone entries
    for (const seg of segments) {
      expect(/^[\u064B-\u065F\u0670]+$/.test(seg)).toBe(false);
    }
    expect(segments.join('')).toBe(arabicWithTashkeel);

    // Cadence pauses appropriately at commas and sentence stops
    expect(getGraphemeDelayMs(' ')).toBeLessThan(getGraphemeDelayMs('أ'));
    expect(getGraphemeDelayMs('،')).toBeGreaterThan(getGraphemeDelayMs('أ'));
    expect(getGraphemeDelayMs('؟')).toBeGreaterThan(getGraphemeDelayMs('،'));
    expect(getGraphemeDelayMs('.')).toBeGreaterThan(getGraphemeDelayMs(','));
  });
});
