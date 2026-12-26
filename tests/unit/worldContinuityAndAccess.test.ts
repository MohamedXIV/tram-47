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
import { getNpcPresenceAtTime } from '../../src/sim/schedules';
import {
  resolveVocativeAddressForNpc,
  useGameStore,
} from '../../src/store/gameStore';
import { DEFAULT_CAIRO_1947_RULE_PACK } from '../../src/sim/rules';

const catalog = PropertyCatalogSchema.parse(cairoPropertiesRaw).properties;

describe('T-28 & T-32 World Continuity, Property Access Gating & Explicit Introductions', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
  });

  it('grants interior access only for un-sublet leased or owned holdings', () => {
    const initial = createInitialPropertyPortfolio(catalog);
    expect(hasAccessToInteriorLocation(initial, catalog, 'hara_room')).toBe(true);
    expect(hasAccessToInteriorLocation(initial, catalog, 'apartment')).toBe(false);
    expect(hasAccessToInteriorLocation(initial, catalog, 'villa_salon')).toBe(false);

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

    const faridPos = getNpcPresenceAtTime('farid_shawky', 'morning')!.position;
    useGameStore.setState({
      location: 'street',
      playerName: 'محمود',
      playerPosition: faridPos,
    });
    useGameStore.getState().talkToNpc('farid_shawky');
    const openingText = useGameStore.getState().activeDialogue?.text.ar ?? '';
    expect(openingText).not.toContain('شقتك في الدور التاني');
    expect(openingText).not.toContain('محمود');
    useGameStore.getState().closeDialogue();

    expect(
      knowsFact(useGameStore.getState().knowledgeLedger, 'farid_shawky', 'player', 'name')
    ).toBe(false);

    useGameStore.getState().talkToNpc('farid_shawky');
    expect(useGameStore.getState().introduceSelfToCurrentNpc()).toBe(true);
    const introReply = useGameStore.getState().activeDialogue?.text.ar ?? '';
    expect(introReply).toContain('محمود');
    expect(
      knowsFact(useGameStore.getState().knowledgeLedger, 'farid_shawky', 'player', 'name')
    ).toBe(true);
  });

  it('serves composed dialogue cleanly for Safiya Hanem on the staircase without legacy storylets', () => {
    const safiyaPos = getNpcPresenceAtTime('hanem_safiya', 'morning', 1, 500)!.position;
    useGameStore.setState({
      location: 'staircase',
      timeSlot: 'morning',
      minuteOfDay: 500,
      playerPosition: safiyaPos,
    });
    useGameStore.getState().talkToNpc('hanem_safiya');
    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg).not.toBeNull();
    expect(dlg?.layer).toBe('composed');
    expect(dlg?.sceneId).toBeUndefined();
  });
});
