import { beforeEach, describe, expect, it } from 'vitest';
import cairoPropertiesRaw from '../../content/properties/cairo_properties.json';
import { PropertyCatalogSchema } from '../../src/narrative/schema';
import {
  createInitialPropertyPortfolio,
  hasAccessToInteriorLocation,
  leasePropertyUnit,
  rentOutPropertyToNpc,
} from '../../src/sim/propertyMarket';
import { knowsFact } from '../../src/sim/knowledge';
import {
  resolveVocativeAddressForNpc,
  useGameStore,
} from '../../src/store/gameStore';
import { DEFAULT_CAIRO_1947_RULE_PACK } from '../../src/sim/rules';

const catalog = PropertyCatalogSchema.parse(cairoPropertiesRaw).properties;

describe('T-28 World Continuity, Property Access Gating & Explicit Introductions', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
  });

  it('grants interior access only for un-sublet leased or owned holdings', () => {
    const initial = createInitialPropertyPortfolio(catalog);
    expect(hasAccessToInteriorLocation(initial, catalog, 'hara_room')).toBe(true);
    expect(hasAccessToInteriorLocation(initial, catalog, 'apartment')).toBe(false);
    expect(hasAccessToInteriorLocation(initial, catalog, 'villa_salon')).toBe(false);

    // Leasing effendiya_second_floor unlocks apartment interior
    const leased = leasePropertyUnit({
      portfolio: initial,
      catalog,
      propertyId: 'effendiya_second_floor',
      piasters: 500,
      day: 2,
    });
    expect(leased.allowed).toBe(true);
    if (!leased.allowed) return;
    expect(hasAccessToInteriorLocation(leased.portfolio, catalog, 'apartment')).toBe(true);

    // Subletting the Effendiya flat to an NPC tenant revokes personal interior access
    const sublet = rentOutPropertyToNpc({
      portfolio: leased.portfolio,
      catalog,
      propertyId: 'effendiya_second_floor',
      day: 3,
    });
    expect(sublet.allowed).toBe(true);
    if (!sublet.allowed) return;
    expect(hasAccessToInteriorLocation(sublet.portfolio, catalog, 'apartment')).toBe(false);
  });

  it('blocks entering unowned apartment and villa doors with a warning, and unlocks once leased', () => {
    // Move player to staircase and attempt staircase_apt_door without owning/leasing an Effendiya flat
    useGameStore.setState({
      location: 'staircase',
      playerPosition: { x: 3.1, z: 0.35 },
    });
    const blockedApt = useGameStore
      .getState()
      .interactWith('staircase_apt_door', { x: 3.1, z: 0.35 });
    expect(blockedApt).toBe(false);
    expect(useGameStore.getState().location).toBe('staircase');
    expect(useGameStore.getState().statusNotice?.tone).toBe('warning');

    // Attempt villa_salon_door without owning/leasing a Zamalek villa
    useGameStore.setState({
      location: 'villa_garden',
      playerPosition: { x: 2.2, z: 0.4 },
    });
    const blockedVilla = useGameStore
      .getState()
      .interactWith('villa_salon_door', { x: 2.2, z: 0.4 });
    expect(blockedVilla).toBe(false);
    expect(useGameStore.getState().location).toBe('villa_garden');
    expect(useGameStore.getState().statusNotice?.tone).toBe('warning');

    // Lease effendiya_second_floor and verify staircase_apt_door now opens cleanly
    useGameStore.setState({ piasters: 500 });
    const leaseRes = useGameStore.getState().leaseProperty('effendiya_second_floor');
    expect(leaseRes).toBe(true);
    useGameStore.setState({
      location: 'staircase',
      playerPosition: { x: 3.1, z: 0.35 },
    });
    const openedApt = useGameStore
      .getState()
      .interactWith('staircase_apt_door', { x: 3.1, z: 0.35 });
    expect(openedApt).toBe(true);
    expect(useGameStore.getState().location).toBe('apartment');
  });

  it('blocks toggleFurnishMode if the player does not hold an Effendiya apartment', () => {
    useGameStore.setState({ location: 'apartment', furnishMode: false });
    useGameStore.getState().toggleFurnishMode();
    expect(useGameStore.getState().furnishMode).toBe(false);
  });

  it('keeps player name unknown to NPCs until explicit introduction and adapts vocative address to rank + name', () => {
    const noneTitle = DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.find((t) => t.id === 'none')!;
    const effendiTitle = DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.find((t) => t.id === 'effendi')!;
    const beyTitle = DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.find((t) => t.id === 'bey_2nd')!;
    const pashaTitle = DEFAULT_CAIRO_1947_RULE_PACK.socialTitles.find((t) => t.id === 'pasha')!;

    expect(
      resolveVocativeAddressForNpc({
        socialTitle: noneTitle,
        playerName: 'محمود',
        npcKnowsPlayerName: false,
      }).ar
    ).toBe('يا أستاذ');
    expect(
      resolveVocativeAddressForNpc({
        socialTitle: effendiTitle,
        playerName: 'محمود',
        npcKnowsPlayerName: false,
      }).ar
    ).toBe('يا أفندي');
    expect(
      resolveVocativeAddressForNpc({
        socialTitle: effendiTitle,
        playerName: 'محمود',
        npcKnowsPlayerName: true,
      }).ar
    ).toBe('يا محمود أفندي');
    expect(
      resolveVocativeAddressForNpc({
        socialTitle: beyTitle,
        playerName: 'محمود',
        npcKnowsPlayerName: true,
      }).ar
    ).toBe('يا محمود بيه');
    expect(
      resolveVocativeAddressForNpc({
        socialTitle: pashaTitle,
        playerName: 'محمود',
        npcKnowsPlayerName: true,
      }).ar
    ).toBe('يا محمود باشا');

    // Talk to Amm Hassan in the street and close without introducing self
    useGameStore.setState({
      location: 'street',
      playerName: 'فريد',
    });
    useGameStore.getState().talkToNpc('amm_hassan');
    const openingText = useGameStore.getState().activeDialogue?.text.ar ?? '';
    expect(openingText).not.toContain('شقتك في الدور التاني');
    expect(openingText).not.toContain('فريد');
    useGameStore.getState().closeDialogue();

    expect(
      knowsFact(useGameStore.getState().knowledgeLedger, 'amm_hassan', 'player', 'name')
    ).toBe(false);

    // Now talk again and explicitly introduce self
    useGameStore.getState().talkToNpc('amm_hassan');
    expect(useGameStore.getState().introduceSelfToCurrentNpc()).toBe(true);
    const introReply = useGameStore.getState().activeDialogue?.text.ar ?? '';
    expect(introReply).toContain('فريد');
    expect(
      knowsFact(useGameStore.getState().knowledgeLedger, 'amm_hassan', 'player', 'name')
    ).toBe(true);
  });

  it('serves visitor-safe Madame Amina dialogue when player does not reside in Effendiya', () => {
    useGameStore.setState({
      location: 'staircase',
      timeSlot: 'morning',
    });
    useGameStore.getState().talkToNpc('madame_amina');
    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg).not.toBeNull();
    // Should NOT trigger storylet_amina_welcome_tea ("جارنا الجديد في الدور التاني")
    expect(dlg?.sceneId).not.toBe('storylet_amina_welcome_tea');
    expect(dlg?.lineId).toBe('amina_stair_visitor_05');
  });
});
