import { beforeEach, describe, expect, it } from 'vitest';
import { getNamedActor } from '../../src/sim/cast';
import { getActiveContentRegistry } from '../../src/sim/contentRegistry';
import { evaluateDialogueActionPermissions } from '../../src/sim/dialogueGating';
import {
  getInteractableById,
  resolveTruthfulInteractableLabel,
} from '../../src/sim/interactions';
import { adjustRelationship } from '../../src/sim/ledgers';
import {
  resolveNpcLiveState,
  resolveScheduleBlockForActor,
} from '../../src/sim/npcLifeEngine';
import { useGameStore } from '../../src/store/gameStore';
import { propertyCatalog } from '../../src/store/storeShared';
import {
  createPasserbyJourney,
  stepPasserbyJourney,
  type ScenePortal,
} from '../../src/world/passerbyManager';

describe('Living 1947 Cairo Overhaul: Fresh Arrival, Real Homes, Purposeful Passersby & Tier Gating', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
  });

  describe('1. Fresh Day-1 Arrival, Pension Lodging & Real Landlords', () => {
    it('starts as a genuine newcomer in hara_alley with ZERO owned/leased properties', () => {
      const state = useGameStore.getState();
      expect(state.location).toBe('hara_alley');
      expect(state.propertyPortfolio.holdings).toHaveLength(0);
      expect(state.propertyPortfolio.primaryResidenceId).toBeNull();
      expect(state.pensionPaidUntilDay).toBe(0);
      expect(state.invitedNpcHomeIds).toHaveLength(0);
    });

    it('never labels hara_room_door as "your room" and blocks entry before leasing from landlord', () => {
      const state = useGameStore.getState();
      const door = getInteractableById('hara_room_door');
      expect(door).toBeDefined();

      const labelAr = resolveTruthfulInteractableLabel({
        interactable: door!,
        portfolio: state.propertyPortfolio,
        propertyCatalog,
        language: 'ar',
        day: state.day,
        pensionPaidUntilDay: state.pensionPaidUntilDay,
        invitedNpcHomeIds: state.invitedNpcHomeIds,
      });
      expect(labelAr).not.toContain('أوضتك');

      // Walk to door and attempt entry while unowned
      const doorPos = { x: -1.8, z: 0.4 };
      useGameStore.setState({ playerPosition: doorPos });
      useGameStore.getState().interactWith('hara_room_door', doorPos);
      expect(useGameStore.getState().location).toBe('hara_alley');
    });

    it('lets newcomer enter El-Wadi Pension, book a night from Hajj Ibrahim, enter guest room, and rest', () => {
      // Enter pension lobby from hara_alley
      const pensionDoorPos = { x: 0.2, z: 0.4 };
      useGameStore.setState({ playerPosition: pensionDoorPos });
      useGameStore.getState().interactWith('hara_pension_door', pensionDoorPos);
      expect(useGameStore.getState().location).toBe('venue_hara_pension_lobby');

      // Guest room door is locked before booking
      const guestDoorPos = { x: 2.5, z: 0.5 };
      useGameStore.setState({ playerPosition: guestDoorPos });
      useGameStore.getState().interactWith('pension_guest_room_door', guestDoorPos);
      expect(useGameStore.getState().location).toBe('venue_hara_pension_lobby');

      // Talk to Hajj Ibrahim and invoke pension_lodging service (even as a stranger!)
      useGameStore.setState({ playerPosition: { x: 0.5, z: 0.5 } });
      const talked = useGameStore.getState().talkToNpc('hajj_ibrahim_pension');
      expect(talked).toBe(true);

      const services = useGameStore.getState().activeDialogue?.availableServices ?? [];
      const bookSvc = services.find((s) => s.kind === 'pension_lodging');
      expect(bookSvc).toBeDefined();
      expect(bookSvc?.available).toBe(true);

      const piastersBefore = useGameStore.getState().piasters;
      const booked = useGameStore.getState().invokeDialogueService(bookSvc!);
      expect(booked).toBe(true);
      expect(useGameStore.getState().pensionPaidUntilDay).toBeGreaterThanOrEqual(1);
      expect(useGameStore.getState().piasters).toBe(piastersBefore - 15);

      // Now close dialogue and enter the guest room
      useGameStore.getState().closeDialogue();
      useGameStore.setState({ playerPosition: guestDoorPos });
      useGameStore.getState().interactWith('pension_guest_room_door', guestDoorPos);
      expect(useGameStore.getState().location).toBe('venue_hara_pension_room');
    });

    it('lets player lease the rooftop room directly from real landlord Hag Saleh in hara_alley', () => {
      // Position next to Hag Saleh during his morning hara_alley schedule (07:30 = minute 450)
      useGameStore.setState({
        day: 1,
        minuteOfDay: 450,
        location: 'hara_alley',
        playerPosition: { x: -1.1, z: 0.4 },
      });
      const talked = useGameStore.getState().talkToNpc('hag_saleh_landlord');
      expect(talked).toBe(true);

      const services = useGameStore.getState().activeDialogue?.availableServices ?? [];
      const leaseSvc = services.find((s) => s.kind === 'landlord_lease');
      expect(leaseSvc).toBeDefined();
      expect(leaseSvc?.propertyId).toBe('hara_rooftop_room');
      expect(leaseSvc?.available).toBe(true);

      const leased = useGameStore.getState().invokeDialogueService(leaseSvc!);
      expect(leased).toBe(true);
      expect(useGameStore.getState().propertyPortfolio.primaryResidenceId).toBe(
        'hara_rooftop_room'
      );

      // Now entering hara_room_door succeeds!
      const roomDoorPos = { x: -1.8, z: 0.4 };
      useGameStore.getState().closeDialogue();
      useGameStore.setState({ playerPosition: roomDoorPos });
      useGameStore.getState().interactWith('hara_room_door', roomDoorPos);
      expect(useGameStore.getState().location).toBe('hara_room');
    });
  });

  describe('2. Real Enterable NPC Homes & Multi-Location Schedules', () => {
    it('moves Sitt Neamat and Ostaz Kamal out of hara_alley into their real enterable homes across the day', () => {
      const neamat = getNamedActor('sitt_neamat')!;
      const kamal = getNamedActor('ostaz_kamal')!;
      expect(neamat.homeLocationId).toBe('home_sitt_neamat');
      expect(kamal.homeLocationId).toBe('home_ostaz_kamal');

      // Sitt Neamat is in hara_alley at 08:00 (480) and inside home_sitt_neamat at 12:30 (750)
      const neamatMorning = resolveScheduleBlockForActor(neamat, 1, 480);
      const neamatNoon = resolveScheduleBlockForActor(neamat, 1, 750);
      expect(neamatMorning?.location).toBe('hara_alley');
      expect(neamatNoon?.location).toBe('home_sitt_neamat');

      // Ostaz Kamal is in hara_alley at 07:30 (450), inside his home for midday rest at 13:20 (800), and back home at 22:00 (1320)
      const kamalMorning = resolveScheduleBlockForActor(kamal, 1, 450);
      const kamalMidday = resolveScheduleBlockForActor(kamal, 1, 800);
      const kamalNight = resolveScheduleBlockForActor(kamal, 1, 1320);
      expect(kamalMorning?.location).toBe('hara_alley');
      expect(kamalMidday?.location).toBe('home_ostaz_kamal');
      expect(kamalNight?.location).toBe('home_ostaz_kamal');

      // Before leaving hara_alley at 10:28 (628 -> block ends at 630), Sitt Neamat walks directly to her home door (x = -3.0)
      const departing = resolveNpcLiveState(neamat, 1, 628);
      expect(departing?.intentPhase).toBe('departing_to_exit');
      expect(departing?.targetPosition.x).toBe(-3.0);
    });

    it('blocks uninvited entry into NPC homes and unlocks access once earned at neighbor_or_colleague tier', () => {
      const registry = getActiveContentRegistry();
      expect(registry.locationsById['home_sitt_neamat']?.venueProfile?.kind).toBe(
        'npc_home'
      );

      // Uninvited player cannot enter Sitt Neamat's home
      const neamatDoorPos = { x: -3.0, z: 0.4 };
      useGameStore.setState({
        location: 'hara_alley',
        playerPosition: neamatDoorPos,
      });
      useGameStore.getState().interactWith('hara_sitt_neamat_door', neamatDoorPos);
      expect(useGameStore.getState().location).toBe('hara_alley');

      // Raise relationship with Sitt Neamat to neighbor_or_colleague (familiarity >= 60, trust >= 25)
      const rels = adjustRelationship(useGameStore.getState().relationships, {
        fromId: 'sitt_neamat',
        toId: 'player',
        familiarityDelta: 65,
        trustDelta: 30,
        affectionDelta: 20,
      });
      useGameStore.setState({
        relationships: rels,
        minuteOfDay: 480,
        playerPosition: { x: -2.6, z: 0.4 },
      });

      expect(useGameStore.getState().talkToNpc('sitt_neamat')).toBe(true);
      expect(useGameStore.getState().requestCurrentNpcHomeInvite()).toBe(true);
      expect(useGameStore.getState().invitedNpcHomeIds).toContain(
        'home_sitt_neamat'
      );

      useGameStore.getState().closeDialogue();
      useGameStore.setState({ playerPosition: neamatDoorPos });
      useGameStore.getState().interactWith('hara_sitt_neamat_door', neamatDoorPos);
      expect(useGameStore.getState().location).toBe('home_sitt_neamat');
    });
  });

  describe('3. Portal-Driven Purposeful Passersby (Zero Ping-Pong)', () => {
    const portals: ScenePortal[] = [
      { id: 'west_edge', x: -5.9, kind: 'edge' },
      { id: 'barber_door', x: -4.2, kind: 'door' },
      { id: 'pension_door', x: 0.2, kind: 'door' },
      { id: 'tram_stop', x: 5.4, kind: 'transit' },
      { id: 'east_edge', x: 6.5, kind: 'edge' },
    ];
    const bounds = { minX: -4.8, maxX: 5.2, z: 1.05 };

    it('picks distinct entry and exit portals and walks strictly in one direction until exiting', () => {
      for (let seed = 1; seed <= 12; seed += 1) {
        let j = createPasserbyJourney({
          bounds,
          seed,
          tripIndex: 0,
          staggeredStart: false,
          portals,
        });
        expect(j.entryPortalId).not.toBe(j.exitPortalId);
        const initialDir = j.direction;
        let exited = false;

        for (let step = 0; step < 600; step += 1) {
          const prevX = j.x;
          const res = stepPasserbyJourney(j, 0.1, bounds, seed, portals);
          j = res.journey;
          if (j.phase === 'exited') {
            exited = true;
            break;
          }
          // Direction never reverses mid-trip
          expect(j.direction).toBe(initialDir);
          if (res.moving) {
            if (initialDir === 1) expect(j.x).toBeGreaterThanOrEqual(prevX);
            else expect(j.x).toBeLessThanOrEqual(prevX);
          }
        }
        expect(exited).toBe(true);
      }
    });
  });

  describe('4. Strict Relationship-Tier Dialogue & Action Gating', () => {
    it('restricts strangers to formal greeting, introduce self, directions, and on-duty services ONLY', () => {
      const strangerPerms = evaluateDialogueActionPermissions({
        socialTier: 'stranger',
        isPasserby: false,
        knowsPlayerName: false,
        knowsPlayerJob: false,
        knowsPlayerResidence: false,
        hasActiveJob: true,
        hasPrimaryResidence: true,
        inquirablePlacesCount: 2,
        hasAvailableServices: true,
        npcHomeLocationId: 'home_sitt_neamat',
        alreadyInvitedToHome: false,
      });

      expect(strangerPerms.canIntroduceSelf).toBe(true);
      expect(strangerPerms.canAskDirections).toBe(true);
      expect(strangerPerms.canUseServices).toBe(true);

      // Strictly forbidden with strangers!
      expect(strangerPerms.canChatMore).toBe(false);
      expect(strangerPerms.canAskRumor).toBe(false);
      expect(strangerPerms.canShareJob).toBe(false);
      expect(strangerPerms.canShareResidence).toBe(false);
      expect(strangerPerms.canAskSchedule).toBe(false);
      expect(strangerPerms.canRequestHomeInvite).toBe(false);
    });

    it('progressively unlocks actions across recognized, acquaintance, and neighbor_or_colleague tiers', () => {
      const base = {
        isPasserby: false,
        knowsPlayerName: true,
        knowsPlayerJob: false,
        knowsPlayerResidence: false,
        hasActiveJob: true,
        hasPrimaryResidence: true,
        inquirablePlacesCount: 1,
        hasAvailableServices: false,
        npcHomeLocationId: 'home_sitt_neamat' as const,
        alreadyInvitedToHome: false,
      };

      const recognized = evaluateDialogueActionPermissions({
        ...base,
        socialTier: 'recognized',
      });
      expect(recognized.canChatMore).toBe(true);
      expect(recognized.canAskRumor).toBe(true);
      expect(recognized.canShareJob).toBe(true);
      expect(recognized.canAskSchedule).toBe(false);
      expect(recognized.canShareResidence).toBe(false);
      expect(recognized.canRequestHomeInvite).toBe(false);

      const acquaintance = evaluateDialogueActionPermissions({
        ...base,
        socialTier: 'acquaintance',
      });
      expect(acquaintance.canAskSchedule).toBe(true);
      expect(acquaintance.canShareResidence).toBe(true);
      expect(acquaintance.canRequestHomeInvite).toBe(false);

      const neighbor = evaluateDialogueActionPermissions({
        ...base,
        socialTier: 'neighbor_or_colleague',
      });
      expect(neighbor.canRequestHomeInvite).toBe(true);
    });

    it('enforces store-level guards so strangers cannot invoke askSchedule or askRumor', () => {
      useGameStore.setState({
        location: 'hara_alley',
        minuteOfDay: 480,
        playerPosition: { x: -2.6, z: 0.4 },
      });
      expect(useGameStore.getState().talkToNpc('sitt_neamat')).toBe(true);
      expect(useGameStore.getState().askCurrentNpcAboutSchedule()).toBe(false);
      expect(useGameStore.getState().askCurrentNpcForRumor()).toBe(false);
      expect(useGameStore.getState().requestCurrentNpcHomeInvite()).toBe(false);
    });
  });
});
