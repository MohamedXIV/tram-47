import { beforeEach, describe, expect, it } from 'vitest';
import dialogueOverlayRaw from '../../src/ui/DialogueOverlay.tsx?raw';
import {
  computeSimMinutesDelta,
  DEFAULT_START_MINUTE,
  deriveTimeSlotFromMinute,
  formatClockTime,
  formatWeekday,
  getWeekdayIdForDay,
  isFridayHoliday,
  stepClockMinutes,
} from '../../src/sim/clock';
import { getNamedActor } from '../../src/sim/cast';
import { getActiveContentRegistry } from '../../src/sim/contentRegistry';
import { evaluateNpcImpression } from '../../src/sim/impressions';
import {
  getInteractableById,
  resolveTruthfulInteractableLabel,
  resolveTruthfulLocationName,
  resolveVenueInteraction,
} from '../../src/sim/interactions';
import {
  createInitialKnowledgeLedger,
  getInquirablePlacesForPlayer,
} from '../../src/sim/knowledge';
import {
  evaluateAllNpcLiveStates,
  getNpcAvailableServices,
  resolveScheduleBlockForActor,
} from '../../src/sim/npcLifeEngine';
import {
  bindPortraitRig,
  DEFAULT_VECTOR_2D_ADAPTER,
  derivePortraitMotionDirective,
  getPortraitRendererAdapter,
  getPortraitRigBinding,
  registerPortraitRendererAdapter,
} from '../../src/sim/portraitMotion';
import { createInitialPropertyPortfolio } from '../../src/sim/propertyMarket';
import {
  buildInitialPlayerProfile,
  createDefaultCharacterDraft,
  DEFAULT_CAIRO_1947_RULE_PACK,
  resolveAllAttributes,
} from '../../src/sim/rules';
import { getActiveSimEnginePort } from '../../src/sim/simEnginePort';
import {
  computeTransitRoute,
  DEFAULT_TRANSIT_NETWORK,
  getTransitStopById,
  isTransitStopRevealed,
} from '../../src/sim/transitNetwork';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';

describe('Living World Overhaul — 9 Architectural Pillars', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
    useGameStore.setState({ hasCompletedOnboarding: true, piasters: 1200 });
  });

  it('1. drives a real HH:MM clock with 7 weekdays, Friday holiday, decoupled 0x/1x/2x/3x speed, and SimEnginePort', () => {
    // Day 1 = Sunday Oct 19, 1947; Day 6 = Friday Oct 24, 1947
    expect(getWeekdayIdForDay(1)).toBe('sun');
    expect(isFridayHoliday(1)).toBe(false);
    expect(getWeekdayIdForDay(6)).toBe('fri');
    expect(isFridayHoliday(6)).toBe(true);
    expect(formatWeekday(6, 'en')).toBe('Friday');
    expect(formatWeekday(6, 'ar')).toBe('الجمعة');

    expect(formatClockTime(DEFAULT_START_MINUTE, 'en')).toBe('07:30 AM');
    expect(deriveTimeSlotFromMinute(450)).toBe('morning');
    expect(deriveTimeSlotFromMinute(540)).toBe('commute');
    expect(deriveTimeSlotFromMinute(660)).toBe('work');
    expect(deriveTimeSlotFromMinute(1110)).toBe('evening');
    expect(deriveTimeSlotFromMinute(1350)).toBe('night');

    // Speed scaling affects ONLY simulation minutes, never Babylon renderDt
    expect(computeSimMinutesDelta(1.0, 0)).toBe(0);
    expect(computeSimMinutesDelta(1.0, 1)).toBe(1);
    expect(computeSimMinutesDelta(1.0, 2)).toBe(2);
    expect(computeSimMinutesDelta(1.0, 3)).toBe(3);

    // Pure Worker/WASM-ready SimEnginePort steps clock & NPC states atomically
    const port = getActiveSimEnginePort();
    const step = port.executeClockTick(
      {
        type: 'tick_clock',
        day: 1,
        minuteOfDay: 450,
        renderDtSeconds: 15,
        timeScale: 2,
        energy: 100,
        nextRentDay: 7,
        rentOverdue: false,
        flags: [],
      },
      (d, m, delta) => evaluateAllNpcLiveStates(d, m, undefined, delta)
    );
    expect(step.clock.minuteOfDay).toBe(480); // +30 minutes -> 08:00 AM (commute)
    expect(step.clock.timeSlot).toBe('commute');
    expect(Object.keys(step.npcStates ?? {}).length).toBeGreaterThanOrEqual(14);

    // Crossing midnight increments day
    const rollover = stepClockMinutes({
      day: 1,
      minuteOfDay: 1430,
      deltaMinutes: 30,
      energy: 70,
      nextRentDay: 7,
      rentOverdue: false,
      flags: [],
    });
    expect(rollover.day).toBe(2);
    expect(rollover.minuteOfDay).toBe(20);
  });

  it('2. gives every named NPC & venue staff a real home, workplace, 7-day schedule, and Friday holiday awareness', () => {
    const staffIds = [
      'usta_hanafi',
      'usta_shukri',
      'tailor_emile',
      'merchant_sadek',
      'clerk_fawzi',
      'effendi_ragab',
      'khawaga_youssef',
      'editor_sami',
    ];

    for (const id of staffIds) {
      const actor = getNamedActor(id);
      expect(actor).toBeDefined();
      expect(actor?.homeLocationId).toBeTruthy();
      expect(actor?.workplaceLocationId).toBeTruthy();
      expect((actor?.weeklySchedule?.length ?? 0) > 0).toBe(true);
    }

    // Workday 10:30 AM (630): Effendi Ragab is on duty inside Ministry Archives
    const ragab = getNamedActor('effendi_ragab')!;
    const workdayBlock = resolveScheduleBlockForActor(ragab, 1, 630);
    expect(workdayBlock?.location).toBe('venue_office_archives');
    expect(workdayBlock?.isOnDuty).toBe(true);

    // Friday 10:30 AM (Day 6): Ministry Archives is closed for Friday holiday
    const fridayServices = getNpcAvailableServices({
      actor: ragab,
      playerLocation: 'venue_office_archives',
      day: 6,
      minuteOfDay: 630,
      activeJobId: 'archives_clerk',
      workedDay: 0,
    });
    expect(fridayServices[0]?.available).toBe(false);

    // Workday 10:30 AM (Day 1): Archives office shift is available via live supervisor
    const workdayServices = getNpcAvailableServices({
      actor: ragab,
      playerLocation: 'venue_office_archives',
      day: 1,
      minuteOfDay: 630,
      activeJobId: 'archives_clerk',
      workedDay: 0,
    });
    expect(workdayServices[0]?.available).toBe(true);
    expect(evaluateAllNpcLiveStates(1, 630)['merchant_sadek']?.location).toBe(
      'venue_zamalek_furnishings'
    );
  });

  it('3. enforces truthful ownership-aware location & door labels (never claiming unowned apartments/villas)', () => {
    const portfolio = createInitialPropertyPortfolio(propertyCatalog);

    // Player starts leasing Hara Rooftop Room ONLY — NOT the Effendiya apartment or Zamalek villa
    const haraRoomEn = resolveTruthfulLocationName({
      locationId: 'hara_room',
      language: 'en',
      portfolio,
      propertyCatalog,
    });
    const unownedAptEn = resolveTruthfulLocationName({
      locationId: 'apartment',
      language: 'en',
      portfolio,
      propertyCatalog,
    });
    const unownedAptAr = resolveTruthfulLocationName({
      locationId: 'apartment',
      language: 'ar',
      portfolio,
      propertyCatalog,
    });

    expect(haraRoomEn.toLowerCase()).toContain('your');
    expect(unownedAptEn.toLowerCase()).not.toContain('your');
    expect(unownedAptAr).not.toContain('شقتك');

    const aptDoor = getInteractableById('staircase_apt_door')!;
    const unownedDoorLabel = resolveTruthfulInteractableLabel({
      interactable: aptDoor,
      language: 'ar',
      portfolio,
      propertyCatalog,
    });
    expect(unownedDoorLabel).not.toContain('شقتك');
  });

  it('4. enforces interior-first venue entry when an interior exists and auto-fallback to UI when interior-less', () => {
    const portfolio = createInitialPropertyPortfolio(propertyCatalog);

    // Zamalek Furnishings has a real 3D interior -> MUST enter interior first
    const furnishingsOutcome = resolveVenueInteraction({
      interiorLocation: 'venue_zamalek_furnishings',
      fallbackModal: 'shop',
      portfolio,
      propertyCatalog,
    });
    expect(furnishingsOutcome).toEqual({
      kind: 'enter_interior',
      targetLocation: 'venue_zamalek_furnishings',
    });

    // Sidewalk Newsstand has NO interior -> auto-defaults dynamically to newspaper modal
    const newsstandOutcome = resolveVenueInteraction({
      fallbackModal: 'newspaper',
      portfolio,
      propertyCatalog,
    });
    expect(newsstandOutcome).toEqual({
      kind: 'fallback_modal',
      modal: 'newspaper',
      venueId: undefined,
    });

    // Unowned private residence -> strictly denied
    const lockedResidence = resolveVenueInteraction({
      interiorLocation: 'apartment',
      requiresPropertyAccess: 'apartment',
      portfolio,
      propertyCatalog,
    });
    expect(lockedResidence.kind).toBe('denied_property_access');
  });

  it('5. infers wayfinding inquiries from live context while strictly excluding current & visited locations', () => {
    const ledger = createInitialKnowledgeLedger('hara_alley', 'hara_room');

    // Day-1 fresh start: NO hardcoded street clue
    const initialInquiries = getInquirablePlacesForPlayer(ledger, {
      currentLocation: 'hara_alley',
      activeJobId: null,
    });
    expect(initialInquiries.some((p) => p.id === 'hara_alley')).toBe(false);
    expect(initialInquiries.some((p) => p.id === 'street')).toBe(false);

    // Once hired as Ministry Archivist, context automatically infers the unvisited Abdeen Archives office
    const hiredInquiries = getInquirablePlacesForPlayer(ledger, {
      currentLocation: 'hara_alley',
      activeJobId: 'archives_clerk',
    });
    expect(hiredInquiries.some((p) => p.id === 'office_archives')).toBe(true);

    // While standing inside the Abdeen Archives office, it MUST NOT appear in inquiries
    const insideOfficeInquiries = getInquirablePlacesForPlayer(ledger, {
      currentLocation: 'venue_office_archives',
      activeJobId: 'archives_clerk',
    });
    expect(insideOfficeInquiries.some((p) => p.id === 'office_archives')).toBe(false);
  });

  it('6. computes multi-faceted NPC impressions, keeps crushes 100% hidden from UI, and supports extensible PortraitRendererAdapters', () => {
    const layla = getNamedActor('layla_mansour')!;
    const draft = createDefaultCharacterDraft(DEFAULT_CAIRO_1947_RULE_PACK);
    const bootstrap = buildInitialPlayerProfile(draft, DEFAULT_CAIRO_1947_RULE_PACK);
    const attrs = resolveAllAttributes(
      bootstrap.profile,
      DEFAULT_CAIRO_1947_RULE_PACK,
      'effendi'
    );

    const imp = evaluateNpcImpression({
      actor: layla,
      relationship: {
        fromId: 'layla_mansour',
        toId: 'player',
        familiarity: 35,
        affection: 28,
        trust: 22,
        respect: 24,
        tags: ['fond_glances'],
      },
      playerProfile: bootstrap.profile,
      resolvedAttributes: attrs,
      effectiveTitleId: 'effendi',
      piasters: 800,
      propertyPortfolio: createInitialPropertyPortfolio(propertyCatalog),
      currentBarberId: 'barber_usta_shukri',
      ownedWardrobeCount: 3,
      romanceEligible: true,
    });
    expect(imp.totalScore).toBeGreaterThan(20);
    expect(Object.keys(imp.axisScores)).toHaveLength(6);

    // Portrait & Motion Framework API: directive + pluggable adapter registry
    const directive = derivePortraitMotionDirective({
      expression: 'smile_warm',
      hiddenCrushStage: 'fond',
      socialTier: 'neighbor_or_colleague',
      impressionScore: 30,
    });
    expect(directive.gaze).toBe('averted_shy');
    expect(directive.blushIntensity).toBeGreaterThan(0.3);
    expect(directive.bodyLanguageCue?.ar.length).toBeGreaterThan(5);

    const cssVars = DEFAULT_VECTOR_2D_ADAPTER.computeMotionStyleVars(directive);
    expect(cssVars['--portrait-gaze-x']).toBe('1.6px');
    expect(Number(cssVars['--portrait-blush'])).toBeGreaterThan(0.3);

    // Future external rig adapter registration test
    registerPortraitRendererAdapter({
      id: 'spine_2d_future_mock',
      label: 'Future Spine2D Rig',
      supports: { gaze: true, blush: true, posture: true, gestures: true },
      computeMotionStyleVars: () => ({ '--custom-rig': 'active' }),
    });
    bindPortraitRig('layla_mansour', {
      rigId: 'layla_spine_v1',
      adapterId: 'spine_2d_future_mock',
    });
    expect(getPortraitRigBinding('layla_mansour')?.adapterId).toBe(
      'spine_2d_future_mock'
    );
    expect(
      getPortraitRendererAdapter('spine_2d_future_mock').computeMotionStyleVars(
        directive
      )['--custom-rig']
    ).toBe('active');

    // Static UI audit: zero crush badges or raw CRUSH_STAGE_META spoilers in DialogueOverlay.tsx
    expect(dialogueOverlayRaw).not.toContain('CRUSH_STAGE_META');
    expect(dialogueOverlayRaw).not.toContain('dialogue-badge-crush');
    expect(dialogueOverlayRaw).not.toContain('SOCIAL_TIER_META');
  });

  it('7. replaces all edge-of-screen portals with the data-driven 1947 Cairo Transit Network (real minutes, fares, transfers & fog)', () => {
    const registry = getActiveContentRegistry();
    const interactableIds = registry.staticInteractables.map((i) => i.id);

    // Zero legacy edge-of-screen teleport gates
    expect(interactableIds).not.toContain('hara_tram_gate');
    expect(interactableIds).not.toContain('street_to_hara_gate');
    expect(interactableIds).not.toContain('villa_street_gate');

    // Diegetic transit stops exist
    expect(interactableIds).toContain('hara_tram_stop');
    expect(interactableIds).toContain('tram_stop');
    expect(interactableIds).toContain('villa_bus_stop');

    // Direct Tram 47 route: El-Sayeda Zeinab -> Effendiya Street
    const direct = computeTransitRoute(
      'stop_sayeda_zeinab',
      'stop_effendiya_47'
    );
    expect(direct).not.toBeNull();
    expect(direct!.transfers).toBe(0);
    expect(direct!.totalMinutes).toBeGreaterThan(0);
    expect(direct!.totalFarePiasters).toBeGreaterThan(0);

    // Multi-line route with transfer: El-Sayeda Zeinab -> Zamalek Bridge (Tram 47 -> Omnibus 12)
    const transfer = computeTransitRoute(
      'stop_sayeda_zeinab',
      'stop_zamalek_bridge'
    );
    expect(transfer).not.toBeNull();
    expect(transfer!.transfers).toBeGreaterThanOrEqual(1);
    expect(transfer!.legs.length).toBeGreaterThanOrEqual(2);
    expect(transfer!.totalMinutes).toBeGreaterThan(direct!.totalMinutes);

    // Epistemic stop fog: Zamalek Bridge is veiled until learned or visited
    const ledger = createInitialKnowledgeLedger('hara_alley', 'hara_room');
    const zamalekStop = getTransitStopById('stop_zamalek_bridge')!;
    const sayedaStop = getTransitStopById('stop_sayeda_zeinab')!;
    expect(
      isTransitStopRevealed({
        stop: sayedaStop,
        playerLocation: 'hara_alley',
        knowledgeLedger: ledger,
      })
    ).toBe(true);
    expect(
      isTransitStopRevealed({
        stop: zamalekStop,
        playerLocation: 'hara_alley',
        knowledgeLedger: ledger,
      })
    ).toBe(false);

    // Boarding via store deducts real ticket fare, advances real clock minutes, and moves player
    const effendiyaStop = getTransitStopById(
      'stop_effendiya_47',
      DEFAULT_TRANSIT_NETWORK
    )!;
    expect(effendiyaStop.knownByDefault).toBe(true);
    const startPiasters = useGameStore.getState().piasters;
    const startMinute = useGameStore.getState().minuteOfDay;
    useGameStore.getState().openTransitMap('stop_sayeda_zeinab');
    expect(useGameStore.getState().boardTransitToStop('stop_effendiya_47')).toBe(
      true
    );
    expect(useGameStore.getState().location).toBe('street');
    expect(useGameStore.getState().piasters).toBe(
      startPiasters - direct!.totalFarePiasters
    );
    expect(useGameStore.getState().minuteOfDay).toBe(
      startMinute + direct!.totalMinutes
    );
  });
});
