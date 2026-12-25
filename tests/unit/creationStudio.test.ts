import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getActiveContentRegistry,
  getDialogueComposerCatalog,
  getLocationDef,
  getRumorCatalog,
  resetContentRegistry,
} from '../../src/sim/contentRegistry';
import {
  createEmptyStudioPack,
  parseStudioPackJson,
  removeStudioActor,
  removeStudioInteractable,
  removeStudioLocation,
  removeStudioOpeningClause,
  removeStudioRumor,
  SAMPLE_STUDIO_EXPANSION_PACK,
  serializeStudioPackJson,
  upsertStudioActor,
  upsertStudioInteractable,
  upsertStudioLocation,
  upsertStudioOpeningClause,
  upsertStudioRumor,
} from '../../src/sim/creationStudio';
import { isWorldInputLocked } from '../../src/sim/interactions';
import { useGameStore } from '../../src/store/gameStore';

describe('Phase 8 (T-35): Creation Studio — Data-Driven Live World Authoring', () => {
  beforeEach(() => {
    resetContentRegistry();
    useGameStore.getState().resetCreationStudioPack();
    useGameStore.getState().startNewGame(false);
    useGameStore.getState().markOnboardingCompleted();
  });

  afterEach(() => {
    useGameStore.getState().resetCreationStudioPack();
    resetContentRegistry();
  });

  it('supports pure CRUD across actors, locations, portals, dialogue clauses, and rumors', () => {
    let pack = createEmptyStudioPack();

    pack = upsertStudioActor(pack, SAMPLE_STUDIO_EXPANSION_PACK.namedActors[0]);
    pack = upsertStudioLocation(pack, SAMPLE_STUDIO_EXPANSION_PACK.locations[0]);
    pack = upsertStudioInteractable(
      pack,
      SAMPLE_STUDIO_EXPANSION_PACK.interactables[0]
    );
    pack = upsertStudioOpeningClause(
      pack,
      SAMPLE_STUDIO_EXPANSION_PACK.openings[0]
    );
    pack = upsertStudioRumor(
      pack,
      SAMPLE_STUDIO_EXPANSION_PACK.ambientRumors[0]
    );

    expect(pack.namedActors).toHaveLength(1);
    expect(pack.locations).toHaveLength(1);
    expect(pack.interactables).toHaveLength(1);
    expect(pack.openings).toHaveLength(1);
    expect(pack.ambientRumors).toHaveLength(1);

    pack = removeStudioActor(pack, 'studio_npc_nadia_groppi');
    pack = removeStudioLocation(pack, 'venue_soliman_atelier');
    pack = removeStudioInteractable(pack, 'door_to_soliman_atelier');
    pack = removeStudioOpeningClause(pack, 'studio_open_groppi_matinee');
    pack = removeStudioRumor(pack, 'studio_rumor_groppi_gala');

    expect(pack.namedActors).toHaveLength(0);
    expect(pack.locations).toHaveLength(0);
    expect(pack.interactables).toHaveLength(0);
    expect(pack.openings).toHaveLength(0);
    expect(pack.ambientRumors).toHaveLength(0);
  });

  it('round-trips JSON export/import and rejects invalid JSON or schema', () => {
    const serialized = serializeStudioPackJson(SAMPLE_STUDIO_EXPANSION_PACK);
    const parsed = parseStudioPackJson(serialized);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.pack.modId).toBe('groppi_soliman_pasha_1947');
      expect(parsed.pack.namedActors[0].id).toBe('studio_npc_nadia_groppi');
    }

    const badSyntax = parseStudioPackJson('{ not valid json');
    expect(badSyntax.ok).toBe(false);

    const badSchema = parseStudioPackJson(
      JSON.stringify({ schemaVersion: '9.9', modId: '' })
    );
    expect(badSchema.ok).toBe(false);
  });

  it('locks world input while Creation Studio is open and closes cleanly', () => {
    const store = useGameStore.getState();
    store.openCreationStudio();
    expect(useGameStore.getState().creationStudioOpen).toBe(true);
    expect(useGameStore.getState().mainMenuOpen).toBe(false);
    expect(isWorldInputLocked(useGameStore.getState())).toBe(true);

    useGameStore.getState().closeCreationStudio();
    expect(useGameStore.getState().creationStudioOpen).toBe(false);
    expect(isWorldInputLocked(useGameStore.getState())).toBe(false);
  });

  it('applies sample expansion pack live into ContentRegistry so the player can talk to the new NPC and walk into the custom venue', () => {
    useGameStore.getState().loadSampleCreationStudioPack();

    const registry = getActiveContentRegistry();
    expect(registry.namedActorsById['studio_npc_nadia_groppi']).toBeDefined();
    expect(getLocationDef('venue_soliman_atelier')?.venueProfile?.kind).toBe(
      'tailor'
    );
    expect(
      getDialogueComposerCatalog().openings.some(
        (c) => c.id === 'studio_open_groppi_matinee'
      )
    ).toBe(true);
    expect(
      getRumorCatalog().ambientRumors.some(
        (r) => r.id === 'studio_rumor_groppi_gala'
      )
    ).toBe(true);
    expect(
      useGameStore
        .getState()
        .rumors.some((r) => r.id === 'studio_rumor_groppi_gala')
    ).toBe(true);

    // Move player to street right next to the newly created NPC and talk to her
    useGameStore.getState().setLocation('street');
    useGameStore.getState().syncPlayerPosition({ x: 3.4, z: -0.7 });
    const talked = useGameStore.getState().talkToNpc('studio_npc_nadia_groppi');
    expect(talked).toBe(true);
    expect(useGameStore.getState().activeDialogue?.speakerId).toBe(
      'studio_npc_nadia_groppi'
    );
    useGameStore.getState().closeDialogue();

    // Walk up to the custom street portal and enter the custom walk-in venue
    const entered = useGameStore
      .getState()
      .interactWith('door_to_soliman_atelier', { x: 7.4, z: -2.6 });
    expect(entered).toBe(true);
    expect(useGameStore.getState().location).toBe('venue_soliman_atelier');

    // Resetting restores the base ContentRegistry cleanly
    useGameStore.getState().resetCreationStudioPack();
    expect(
      getActiveContentRegistry().namedActorsById['studio_npc_nadia_groppi']
    ).toBeUndefined();
    expect(getLocationDef('venue_soliman_atelier')).toBeUndefined();
  });
});
