import { beforeEach, describe, expect, it } from 'vitest';
import {
  getActiveContentRegistry,
  getLocationDef,
} from '../../src/sim/contentRegistry';
import {
  getBarbersForVenue,
  getClothingForVenue,
  isSalonOrTailorVenue,
} from '../../src/sim/wardrobeAndBarbers';
import { useGameStore } from '../../src/store/gameStore';
import { wardrobeAndBarbersCatalog } from '../../src/store/storeShared';

describe('T-33: Zero Magic Buttons & Diegetic Walk-In Venues', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
    useGameStore.setState({ hasCompletedOnboarding: true, piasters: 1500 });
  });

  it('blocks remote salon/tailor access, clothing purchases, and haircuts from streets and apartments', () => {
    for (const loc of ['hara_alley', 'street', 'apartment'] as const) {
      useGameStore.getState().setLocation(loc);
      const state = useGameStore.getState();

      expect(state.openBarberSalon()).toBe(false);
      expect(useGameStore.getState().barberSalonOpen).toBe(false);
      expect(useGameStore.getState().statusNotice?.tone).toBe('warning');

      expect(state.buyClothing('attire_effendi_suit')).toBe(false);
      expect(state.getBarberHaircut('barber_usta_hanafi', 'hair_classic_part')).toBe(
        false
      );
      expect(useGameStore.getState().piasters).toBe(1500);
    }
  });

  it('navigates into and out of all three walk-in venues and opens services via living staff dialogue', () => {
    // 1. Hara Alley -> Hara Barbershop -> Talk to Usta Hanafi -> Service -> Exit
    useGameStore.getState().setLocation('hara_alley');
    useGameStore.setState({ day: 1, minuteOfDay: 600, timeSlot: 'work' });
    useGameStore.getState().interactWith('hara_barber_door', { x: -4.2, z: 0.4 });
    expect(useGameStore.getState().location).toBe('venue_hara_barber');

    useGameStore.getState().syncPlayerPosition({ x: 0.8, z: 0.6 });
    expect(useGameStore.getState().talkToNpc('usta_hanafi')).toBe(true);
    const hanafiService = useGameStore
      .getState()
      .activeDialogue?.availableServices?.find((s) => s.kind === 'barber');
    expect(hanafiService?.available).toBe(true);
    expect(useGameStore.getState().invokeDialogueService(hanafiService!)).toBe(true);
    expect(useGameStore.getState().barberSalonOpen).toBe(true);
    expect(useGameStore.getState().activeSalonVenueId).toBe('venue_hara_barber');

    useGameStore.getState().closeBarberSalon();
    useGameStore.getState().interactWith('hara_barber_exit', { x: -2.4, z: -0.5 });
    expect(useGameStore.getState().location).toBe('hara_alley');
    expect(useGameStore.getState().barberSalonOpen).toBe(false);

    // 2. Street -> Effendiya Salon -> Talk to Usta Shukri -> Service -> Exit
    useGameStore.getState().setLocation('street');
    useGameStore.getState().interactWith('street_barber_door', { x: 1.0, z: 0.4 });
    expect(useGameStore.getState().location).toBe('venue_effendiya_salon');

    useGameStore.getState().syncPlayerPosition({ x: 0.8, z: 0.6 });
    expect(useGameStore.getState().talkToNpc('usta_shukri')).toBe(true);
    const shukriService = useGameStore
      .getState()
      .activeDialogue?.availableServices?.find((s) => s.kind === 'barber');
    expect(shukriService?.available).toBe(true);
    expect(useGameStore.getState().invokeDialogueService(shukriService!)).toBe(true);
    expect(useGameStore.getState().barberSalonOpen).toBe(true);
    expect(useGameStore.getState().activeSalonVenueId).toBe('venue_effendiya_salon');

    useGameStore.getState().closeBarberSalon();
    useGameStore.getState().interactWith('effendiya_salon_exit', { x: -3.4, z: 0.5 });
    expect(useGameStore.getState().location).toBe('street');

    // 3. Street -> Effendiya Tailor -> Talk to Tailor Emile -> Service -> Exit
    useGameStore.getState().interactWith('street_tailor_door', { x: 4.85, z: 0.4 });
    expect(useGameStore.getState().location).toBe('venue_effendiya_tailor');

    useGameStore.getState().syncPlayerPosition({ x: 0.9, z: 0.6 });
    expect(useGameStore.getState().talkToNpc('tailor_emile')).toBe(true);
    const emileService = useGameStore
      .getState()
      .activeDialogue?.availableServices?.find((s) => s.kind === 'tailor');
    expect(emileService?.available).toBe(true);
    expect(useGameStore.getState().invokeDialogueService(emileService!)).toBe(true);
    expect(useGameStore.getState().barberSalonOpen).toBe(true);
    expect(useGameStore.getState().activeSalonVenueId).toBe('venue_effendiya_tailor');

    useGameStore.getState().closeBarberSalon();
    useGameStore.getState().interactWith('effendiya_tailor_exit', { x: -3.4, z: 0.5 });
    expect(useGameStore.getState().location).toBe('street');
  });

  it('enforces strict venue-exclusive catalogs across Hara Barbershop, Effendiya Salon, and Effendiya Tailor', () => {
    // Hara Barbershop: only Usta Hanafi, zero clothing
    expect(
      getBarbersForVenue(wardrobeAndBarbersCatalog, 'venue_hara_barber').map((b) => b.id)
    ).toEqual(['barber_usta_hanafi']);
    expect(
      getClothingForVenue(wardrobeAndBarbersCatalog, 'venue_hara_barber')
    ).toHaveLength(0);

    useGameStore.getState().setLocation('venue_hara_barber');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_usta_shukri', 'hair_effendi_pomade')
    ).toBe(false);
    expect(useGameStore.getState().buyClothing('attire_effendi_suit')).toBe(false);

    // Effendiya Salon: Usta Shukri + famous barbers, zero clothing, blocks Usta Hanafi
    expect(
      getBarbersForVenue(wardrobeAndBarbersCatalog, 'venue_effendiya_salon').map(
        (b) => b.id
      )
    ).toEqual([
      'barber_usta_shukri',
      'barber_monsieur_antoine',
      'barber_khawaga_constantin',
    ]);
    expect(
      getClothingForVenue(wardrobeAndBarbersCatalog, 'venue_effendiya_salon')
    ).toHaveLength(0);

    useGameStore.getState().setLocation('venue_effendiya_salon');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_usta_hanafi', 'hair_classic_part')
    ).toBe(false);
    expect(useGameStore.getState().buyClothing('attire_effendi_suit')).toBe(false);

    // Effendiya Tailor: all 5 garments, zero barbers, blocks haircuts
    expect(
      getBarbersForVenue(wardrobeAndBarbersCatalog, 'venue_effendiya_tailor')
    ).toHaveLength(0);
    expect(
      getClothingForVenue(wardrobeAndBarbersCatalog, 'venue_effendiya_tailor')
    ).toHaveLength(5);

    useGameStore.getState().setLocation('venue_effendiya_tailor');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_usta_hanafi', 'hair_classic_part')
    ).toBe(false);
    expect(useGameStore.getState().buyClothing('attire_effendi_suit')).toBe(true);
  });

  it('defines data-driven venueProfile metadata and interior interactables for every walk-in venue', () => {
    const registry = getActiveContentRegistry();
    for (const venueId of [
      'venue_hara_barber',
      'venue_effendiya_salon',
      'venue_effendiya_tailor',
    ] as const) {
      expect(isSalonOrTailorVenue(wardrobeAndBarbersCatalog, venueId)).toBe(true);
      const def = getLocationDef(venueId);
      expect(def).toBeDefined();
      expect(def?.venueProfile).toBeDefined();
      const venueInteractables = registry.staticInteractables.filter(
        (i) => i.location === venueId
      );
      expect(venueInteractables.some((i) => i.action?.type === 'portal')).toBe(true);
      expect((def?.venueProfile?.staffNpcIds?.length ?? 0) > 0).toBe(true);
    }
  });
});
