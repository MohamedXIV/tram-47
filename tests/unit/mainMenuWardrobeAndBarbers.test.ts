import { beforeEach, describe, expect, it } from 'vitest';
import { isWorldInputLocked } from '../../src/sim/interactions';
import { createDefaultCharacterDraft } from '../../src/sim/rules';
import { useGameStore } from '../../src/store/gameStore';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';

describe('T-29 & T-33: Main Menu, New-Game-Only Creator, Owned Wardrobe & Famous Barbers (Diegetic Venues)', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
    useGameStore.setState({ hasCompletedOnboarding: false, piasters: 1500 });
  });

  it('locks world input when Main Menu or Barber & Tailor modal is open inside a venue', () => {
    const store = useGameStore.getState();
    expect(isWorldInputLocked(store)).toBe(false);

    store.openMainMenu();
    expect(useGameStore.getState().mainMenuOpen).toBe(true);
    expect(isWorldInputLocked(useGameStore.getState())).toBe(true);

    store.closeMainMenu();
    expect(isWorldInputLocked(useGameStore.getState())).toBe(false);

    // T-33: Must physically walk into a salon/tailor venue before opening its service menu
    store.setLocation('venue_hara_barber');
    expect(useGameStore.getState().openBarberSalon()).toBe(true);
    expect(useGameStore.getState().barberSalonOpen).toBe(true);
    expect(useGameStore.getState().activeSalonVenueId).toBe('venue_hara_barber');
    expect(isWorldInputLocked(useGameStore.getState())).toBe(true);

    useGameStore.getState().closeBarberSalon();
    expect(isWorldInputLocked(useGameStore.getState())).toBe(false);
  });

  it('restricts Character Creation to New Game once onboarding is completed', () => {
    const store = useGameStore.getState();
    store.openCharacterCreation();
    expect(useGameStore.getState().characterCreationOpen).toBe(true);

    const draft = createDefaultCharacterDraft(store.activeRulePack);
    draft.name = 'كمال';
    expect(store.applyCharacterCreation(draft)).toBe(true);
    expect(useGameStore.getState().hasCompletedOnboarding).toBe(true);
    expect(useGameStore.getState().characterCreationOpen).toBe(false);

    // Mid-game attempts to reopen Character Creation must be blocked
    useGameStore.getState().openCharacterCreation();
    expect(useGameStore.getState().characterCreationOpen).toBe(false);
    expect(useGameStore.getState().statusNotice?.tone).toBe('info');

    // Starting a New Game resets onboarding and opens Character Creation
    useGameStore.getState().startNewGame(true);
    expect(useGameStore.getState().characterCreationOpen).toBe(true);
    expect(useGameStore.getState().hasCompletedOnboarding).toBe(false);
  });

  it('enforces owned wardrobe purchasing at the Tailor venue before equipping luxury attire', () => {
    const store = useGameStore.getState();
    expect(store.ownedWardrobeIds).toContain('attire_baladi_crisp');
    expect(store.ownedWardrobeIds).not.toContain('attire_soliman_pasha_tailored');
    expect(store.ownedWardrobeIds).not.toContain('accessory_tortoiseshell_monocle');

    // Cannot equip unowned items
    expect(
      store.equipAppearance('body', 'attire_soliman_pasha_tailored')
    ).toBe(false);
    expect(
      store.equipAppearance('accessory', 'accessory_tortoiseshell_monocle')
    ).toBe(false);

    // Walk into Effendiya Tailor to purchase bespoke suit & monocle
    store.setLocation('venue_effendiya_tailor');
    expect(
      useGameStore.getState().buyClothing('attire_soliman_pasha_tailored')
    ).toBe(true);
    expect(
      useGameStore.getState().buyClothing('accessory_tortoiseshell_monocle')
    ).toBe(true);

    const after = useGameStore.getState();
    expect(after.piasters).toBe(1500 - 650 - 260);
    expect(after.ownedWardrobeIds).toContain('attire_soliman_pasha_tailored');
    expect(after.ownedWardrobeIds).toContain('accessory_tortoiseshell_monocle');

    const visuals = after.getPlayerRuleSnapshot().resolvedVisuals;
    expect(visuals.bodyStyle).toBe('soliman_tailored');
    expect(visuals.hasMonocle).toBe(true);
  });

  it('discovers famous Tier-3 barbers via the Newspaper and applies haircut unlocks & non-stacking grooming buffs at their salons', () => {
    const store = useGameStore.getState();
    expect(store.discoveredBarberIds).toContain('barber_usta_hanafi');
    expect(store.discoveredBarberIds).toContain('barber_usta_shukri');
    expect(store.discoveredBarberIds).not.toContain('barber_monsieur_antoine');
    expect(store.discoveredBarberIds).not.toContain('barber_khawaga_constantin');

    // Undiscovered famous barber cannot be visited yet even inside Effendiya Salon
    store.setLocation('venue_effendiya_salon');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_monsieur_antoine', 'hair_film_star_wave')
    ).toBe(false);

    // Reading the Newspaper reveals famous salon classifieds
    useGameStore.getState().openNewspaper();
    const afterNews = useGameStore.getState();
    expect(afterNews.discoveredBarberIds).toContain('barber_monsieur_antoine');
    expect(afterNews.discoveredBarberIds).toContain('barber_khawaga_constantin');

    // Visit Usta Hanafi at the Hara Barbershop, then Monsieur Antoine at Effendiya Salon
    afterNews.setLocation('venue_hara_barber');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_usta_hanafi', 'hair_classic_part')
    ).toBe(true);

    useGameStore.getState().setLocation('venue_effendiya_salon');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_monsieur_antoine', 'hair_film_star_wave')
    ).toBe(true);

    const afterCut = useGameStore.getState();
    expect(afterCut.currentBarberId).toBe('barber_monsieur_antoine');
    expect(afterCut.ownedWardrobeIds).toContain('portrait_film_star_hair');
    expect(afterCut.getPlayerRuleSnapshot().resolvedVisuals.headStyle).toBe(
      'film_star'
    );
    const groomingMods = (
      afterCut.playerRuleProfile.temporaryModifiers ?? []
    ).filter((m) => m.sourceId.startsWith('grooming_'));
    expect(groomingMods.every((m) => m.sourceId === 'grooming_monsieur_antoine')).toBe(
      true
    );
  });

  it('persists owned wardrobe, discovered barbers, and current barber across Save/Load', () => {
    const store = useGameStore.getState();
    store.openNewspaper();
    store.setLocation('venue_effendiya_tailor');
    expect(useGameStore.getState().buyClothing('accessory_silver_cane')).toBe(true);
    useGameStore.getState().setLocation('venue_effendiya_salon');
    expect(
      useGameStore
        .getState()
        .getBarberHaircut('barber_khawaga_constantin', 'hair_royal_grooming')
    ).toBe(true);

    const snapshot = buildSaveSnapshot(
      useGameStore.getState().getSimulationSnapshot()
    );
    const parsed = parseSaveSnapshot(snapshot);
    expect(parsed).not.toBeNull();

    // Reset and restore from parsed save while Main Menu is open
    useGameStore.getState().startNewGame(false);
    useGameStore.getState().openMainMenu();
    useGameStore.getState().restoreSimulationState(parsed!.state);

    const restored = useGameStore.getState();
    expect(restored.mainMenuOpen).toBe(false);
    expect(restored.ownedWardrobeIds).toContain('accessory_silver_cane');
    expect(restored.discoveredBarberIds).toContain('barber_khawaga_constantin');
    expect(restored.currentBarberId).toBe('barber_khawaga_constantin');
  });
});
