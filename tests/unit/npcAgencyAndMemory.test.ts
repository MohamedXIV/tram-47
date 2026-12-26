import { describe, expect, it } from 'vitest';
import { composeNpcUtterance } from '../../src/narrative/dialogueComposer';
import { getAllNamedActors } from '../../src/sim/cast';
import {
  getDialogueComposerCatalog,
  getNpcDialogueVoice,
  getRumorCatalog,
} from '../../src/sim/contentRegistry';
import {
  computeAutonomousTargetPosition,
  resolveNpcLiveState,
} from '../../src/sim/npcLifeEngine';
import {
  doesNpcKnowPlayerIsNeighbor,
  doesNpcKnowPlayerJob,
  hasNpcMetPlayer,
  recordNpcInteraction,
  recordNpcMemoryEvent,
} from '../../src/sim/npcMemory';
import { evaluateProactiveInitiation } from '../../src/sim/proactiveInitiation';
import { createInitialRumors } from '../../src/sim/rumors';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';
import {
  createPasserbyJourney,
  stepPasserbyJourney,
} from '../../src/world/passerbyManager';

describe('NPC Goal-Driven Agency, One-Way Passersby, Episodic Memory & Epistemic Dialogue', () => {
  it('passersby walk purposefully in ONE direction toward a street exit and NEVER ping-pong back and forth', () => {
    const bounds = { minX: -5.5, maxX: 5.5, z: 1.0 };

    for (let seed = 1; seed <= 12; seed += 1) {
      let journey = createPasserbyJourney({
        bounds,
        seed,
        tripIndex: 0,
        staggeredStart: false,
      });
      const initialDirection = journey.direction;
      let prevX = journey.x;
      let reachedExit = false;

      for (let step = 0; step < 300; step += 1) {
        const res = stepPasserbyJourney(journey, 0.2, bounds, seed);
        journey = res.journey;

        if (journey.phase === 'exited') {
          reachedExit = true;
          expect(res.visible).toBe(false);
          break;
        }

        // Direction must NEVER flip mid-trip (zero ping-pong)
        expect(journey.direction).toBe(initialDirection);
        if (initialDirection === 1) {
          expect(journey.x).toBeGreaterThanOrEqual(prevX - 0.0001);
        } else {
          expect(journey.x).toBeLessThanOrEqual(prevX + 0.0001);
        }
        prevX = journey.x;
      }

      expect(reachedExit).toBe(true);
    }
  });

  it('named NPCs stay calmly settled at their activity station instead of pacing back and forth every 4 minutes, and walk to exit before leaving', () => {
    const actors = Object.values(getAllNamedActors());
    const layla = actors.find((a) => a.id === 'layla_mansour');
    expect(layla).toBeDefined();

    // Layla's morning workday block is 07:00 (420) -> 09:00 (540) on street at x=-4.8
    // Over 25 consecutive minutes in the middle of her block, she must NOT ping-pong every 4 minutes
    let directionChanges = 0;
    let lastX = computeAutonomousTargetPosition(
      layla!,
      { x: -4.8, z: 0.85 },
      -5.6,
      -3.6,
      440
    ).x;
    let lastDelta = 0;

    for (let m = 441; m <= 470; m += 1) {
      const nextX = computeAutonomousTargetPosition(
        layla!,
        { x: -4.8, z: 0.85 },
        -5.6,
        -3.6,
        m
      ).x;
      const delta = nextX - lastX;
      if (Math.abs(delta) > 0.05) {
        if (lastDelta !== 0 && Math.sign(delta) !== Math.sign(lastDelta)) {
          directionChanges += 1;
        }
        lastDelta = delta;
      }
      lastX = nextX;
    }

    // At most 1 calm step out & back across 30 minutes (NEVER 6+ sine-wave oscillations)
    expect(directionChanges).toBeLessThanOrEqual(1);

    // 2 minutes before her shift moves to venue_office_press (540), she enters 'departing_to_exit'
    const departingState = resolveNpcLiveState(layla!, 1, 538);
    expect(departingState).not.toBeNull();
    expect(departingState!.intentPhase).toBe('departing_to_exit');
    expect(departingState!.nextLocationId).toBe('venue_office_press');
    expect(departingState!.nextDestinationLabel).not.toBeNull();
    expect(Math.abs(departingState!.targetPosition.x)).toBeGreaterThan(5.0);
  });

  it('first-ever meeting with ANY named NPC strictly enforces 1947 stranger reserve — ZERO neighbor claims, ZERO unearned familiarity, ZERO unlearned job mentions', () => {
    const catalog = getDialogueComposerCatalog();
    const actors = Object.values(getAllNamedActors());
    const forbiddenFirstMeetAr = ['جارنا', 'الجيران', 'دايماً', 'بيني وبينك', 'شقتك'];
    const forbiddenFirstMeetEn = ['neighbor', 'always welcome', 'between us'];

    for (const actor of actors) {
      for (let seed = 1; seed <= 6; seed += 1) {
        const utterance = composeNpcUtterance(catalog, {
          speakerId: actor.id,
          speakerName: actor.identity.observableDescriptor,
          voice: getNpcDialogueVoice(actor.id),
          address: { ar: 'يا أفندي', en: 'Effendi' },
          locationName: { ar: 'شارع حي الأفندية', en: 'Effendiya Street' },
          timeSlot: 'morning',
          day: 1,
          socialTier: 'stranger',
          crushStage: 'none',
          hasMetBefore: false,
          knowsPlayerName: false,
          knowsPlayerJob: false,
          knowsPlayerIsNeighbor: false,
          memoryEvents: [],
          npcActivity: { ar: 'يرتب أوراقه', en: 'sorting papers' },
          playerJobTitle: { ar: 'كاتب محفوظات', en: 'Archives Clerk' },
          recentClauseIds: [],
          seed,
        });

        // Must never leak job when knowsPlayerJob is false
        expect(utterance.topic).not.toBe('player_career');
        expect(utterance.topic).not.toBe('neighbor_bond');
        expect(utterance.topic).not.toBe('crush_hint');
        expect(utterance.text.ar).not.toContain('كاتب محفوظات');
        expect(utterance.text.en).not.toContain('Archives Clerk');

        for (const bad of forbiddenFirstMeetAr) {
          expect(utterance.text.ar).not.toContain(bad);
        }
        for (const bad of forbiddenFirstMeetEn) {
          expect(utterance.text.en.toLowerCase()).not.toContain(bad);
        }
      }
    }
  });

  it('complete strangers NEVER proactively walk up to gossip or check in before meeting', () => {
    const rumors = createInitialRumors(getRumorCatalog(), 1);
    const prompt = evaluateProactiveInitiation({
      day: 1,
      timeSlot: 'morning',
      location: 'street',
      playerPosition: { x: -4.6, z: 0.85 },
      relationships: [],
      knowledgeLedger: [],
      npcMemories: [],
      rumors,
      proactiveInitiatedKeys: [],
      composerCatalog: getDialogueComposerCatalog(),
    });

    expect(prompt).toBeNull();
  });

  it('tracks real NPC episodic memory and only unlocks neighbor/job recognition after the player genuinely shares them', () => {
    const store = useGameStore.getState();
    store.startNewGame(false);

    // Move to street near Layla Mansour (homeDistrict: effendiya_tram47, while player lives in sayeda_zeinab hara_room!)
    useGameStore.setState({
      location: 'street',
      playerPosition: { x: -4.8, z: 0.85 },
      day: 1,
      minuteOfDay: 450,
      timeSlot: 'morning',
    });

    expect(hasNpcMetPlayer(useGameStore.getState().npcMemories, 'layla_mansour')).toBe(false);

    // First conversation records first_meeting memory
    const talked = useGameStore.getState().talkToNpc('layla_mansour', {
      npcPositionOverride: { x: -4.8, z: 0.85 },
    });
    expect(talked).toBe(true);

    const afterFirst = useGameStore.getState();
    expect(hasNpcMetPlayer(afterFirst.npcMemories, 'layla_mansour')).toBe(true);
    expect(afterFirst.npcMemories.find((m) => m.npcId === 'layla_mansour')?.firstMetLocation).toBe('street');

    // Apply for job — Layla STILL must NOT know the player's job yet
    useGameStore.getState().applyForJob('archives_clerk');
    expect(
      doesNpcKnowPlayerJob(
        useGameStore.getState().knowledgeLedger,
        useGameStore.getState().npcMemories,
        'layla_mansour'
      )
    ).toBe(false);

    // At stranger tier, personal sharing & schedule inquiry are strictly blocked
    expect(useGameStore.getState().shareJobWithCurrentNpc()).toBe(false);
    expect(useGameStore.getState().askCurrentNpcAboutSchedule()).toBe(false);

    // Lease hara_rooftop_room (sayeda_zeinab) and earn acquaintance tier with Layla (familiarity >= 35, trust >= 10)
    expect(useGameStore.getState().leaseProperty('hara_rooftop_room', true)).toBe(true);
    useGameStore.setState({
      relationships: [
        ...useGameStore.getState().relationships.filter(
          (r) => !(r.fromId === 'layla_mansour' && r.toId === 'player')
        ),
        {
          fromId: 'layla_mansour',
          toId: 'player',
          familiarity: 40,
          affection: 14,
          trust: 15,
          respect: 12,
          tags: [],
        },
      ],
      activeDialogue: {
        ...useGameStore.getState().activeDialogue!,
        socialTier: 'acquaintance',
      },
    });

    // Explicitly share job with Layla -> now she knows & remembers it
    expect(useGameStore.getState().shareJobWithCurrentNpc()).toBe(true);
    expect(
      doesNpcKnowPlayerJob(
        useGameStore.getState().knowledgeLedger,
        useGameStore.getState().npcMemories,
        'layla_mansour'
      )
    ).toBe(true);

    // Explicitly share residence (player lives in sayeda_zeinab hara_room, Layla lives in effendiya_tram47)
    // -> she learns where you live, but knowsPlayerIsNeighbor MUST stay FALSE!
    expect(useGameStore.getState().shareResidenceWithCurrentNpc()).toBe(true);
    expect(
      doesNpcKnowPlayerIsNeighbor({
        npcId: 'layla_mansour',
        ledger: useGameStore.getState().knowledgeLedger,
        memories: useGameStore.getState().npcMemories,
        portfolio: useGameStore.getState().propertyPortfolio,
        propertyCatalog,
      })
    ).toBe(false);

    // Ask Layla where she is headed -> reveals her real live schedule & destination
    expect(useGameStore.getState().askCurrentNpcAboutSchedule()).toBe(true);
    expect(useGameStore.getState().activeDialogue?.text.ar).toContain('صحافة');

    // Pure memory helper check: recording events keeps interaction counts and unique events clean
    const mem1 = recordNpcInteraction([], {
      npcId: 'ostaz_kamal',
      day: 1,
      minuteOfDay: 480,
      location: 'hara_alley',
    });
    const mem2 = recordNpcMemoryEvent(mem1, {
      npcId: 'ostaz_kamal',
      day: 1,
      minuteOfDay: 481,
      location: 'hara_alley',
      eventKind: 'exchanged_names',
    });
    expect(mem2[0].interactionCount).toBe(1);
    expect(mem2[0].events.map((e) => e.kind)).toEqual(['first_meeting', 'exchanged_names']);
  });
});
