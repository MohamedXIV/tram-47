import { afterEach, describe, expect, it } from 'vitest';
import { getNamedActor } from '../../src/sim/cast';
import {
  applyContentModPatches,
  getActiveContentRegistry,
  getLocationDef,
  getNpcFormalName,
  resetContentRegistry,
  resolveLocationSpawnPosition,
} from '../../src/sim/contentRegistry';
import {
  evaluateInteractionGate,
  getInteractablesForLocation,
} from '../../src/sim/interactions';
import { getNpcsInLocation } from '../../src/sim/schedules';
import { useGameStore } from '../../src/store/gameStore';

describe('T-29.5: Data-Driven ContentRegistry & Mod Overlays', () => {
  afterEach(() => {
    resetContentRegistry();
  });

  it('loads all base Cairo 1947 actors, locations, interactables, and dialogue pools from JSON', () => {
    const reg = getActiveContentRegistry();
    expect(Object.keys(reg.namedActorsById).length).toBeGreaterThanOrEqual(7);
    expect(Object.keys(reg.locationsById).length).toBeGreaterThanOrEqual(7);
    expect(reg.staticInteractables.length).toBeGreaterThanOrEqual(22);
    expect(reg.dialoguePoolsByNpcId['nadia']).toBeDefined();
    expect(reg.dialoguePoolsByNpcId['moallem_abdo']).toBeDefined();
    expect(getLocationDef('apartment')?.canFurnish).toBe(true);
    expect(resolveLocationSpawnPosition('staircase', 'apartment')).toEqual({
      x: 2.3,
      z: 0.35,
    });
  });

  it('allows a Mod JSON patch to add a brand-new NPC with schedule and dialogue pool without TypeScript edits', () => {
    applyContentModPatches([
      {
        modId: 'mod_soliman_pasha_salon',
        namedActors: [
          {
            id: 'monsieur_antoine_npc',
            tier: 'secondary',
            formalName: { ar: 'مسيو أنطوان', en: 'Monsieur Antoine' },
            introSelfFlags: ['met_monsieur_antoine'],
            appearance: {
              archetype: 'effendi',
              headVariant: 'head_antoine_01',
              bodyVariant: 'suit_linen_1947',
              hatVariant: 'none',
              paletteHint: 'ivory_gold',
            },
            identity: {
              observableDescriptor: {
                ar: 'حلاق أنيق أمام صالون سليمان باشا',
                en: 'Dapper Barber Outside Soliman Pasha Salon',
              },
              knownFullLabel: { ar: 'مسيو أنطوان', en: 'Monsieur Antoine' },
              roleLabel: { ar: 'حلاق المشاهير', en: 'Celebrity Barber' },
            },
            knowledgeProfile: {
              homeDistrict: 'abdeen_downtown',
              workDistrict: 'abdeen_downtown',
              familiarDistricts: ['abdeen_downtown', 'garden_city_zamalek'],
              knownTransitPlaces: ['street', 'villa_garden'],
              knownLocalPlaces: ['street'],
            },
            components: {
              lifeMatrix: { enabled: true, autonomyWeight: 0.8 },
            },
            schedule: {
              morning: {
                location: 'street',
                position: { x: 1.8, z: 0.9 },
                interactionRadius: 2.0,
                activity: 'trimming_moustaches',
              },
            },
          },
        ],
        dialoguePools: {
          monsieur_antoine_npc: {
            speakerId: 'monsieur_antoine_npc',
            entries: [
              {
                id: 'antoine_hello_01',
                speaker: 'monsieur_antoine_npc',
                act: 'greeting',
                conditions: {
                  locations: ['street'],
                  timeSlots: ['morning'],
                },
                weights: { base: 10 },
                cooldownDays: 0,
                expression: 'smile_warm',
                text: {
                  ar: 'أهلاً بك في صالون سليمان باشا يا أفندي.',
                  en: 'Welcome to Soliman Pasha Salon, Effendi.',
                },
              },
            ],
          },
        },
      },
    ]);

    expect(getNamedActor('monsieur_antoine_npc')?.id).toBe('monsieur_antoine_npc');
    expect(getNpcFormalName('monsieur_antoine_npc').ar).toBe('مسيو أنطوان');

    const morningStreetNpcs = getNpcsInLocation('street', 'morning');
    expect(morningStreetNpcs.some((n) => n.npcId === 'monsieur_antoine_npc')).toBe(
      true
    );

    const interactables = getInteractablesForLocation('street', [], 'morning');
    const antoineInter = interactables.find(
      (i) => i.id === 'monsieur_antoine_npc'
    );
    expect(antoineInter?.action).toEqual({
      type: 'talk_npc',
      npcId: 'monsieur_antoine_npc',
    });

    const gate = evaluateInteractionGate({
      interactableId: 'monsieur_antoine_npc',
      playerLocation: 'street',
      playerPosition: { x: 1.8, z: 0.9 },
      timeSlot: 'morning',
      locked: false,
    });
    expect(gate.allowed).toBe(true);
  });

  it('allows a Mod JSON patch to add a new Location and declarative Portal that interactWith dispatches dynamically', () => {
    applyContentModPatches([
      {
        modId: 'mod_groppi_cafe',
        locations: [
          {
            id: 'groppi_garden',
            name: { ar: 'حديقة جروبي', en: 'Groppi Garden' },
            isExterior: true,
            canFurnish: false,
            onVisitFlag: 'visited_groppi',
            spawnPosition: { x: 0, z: 0 },
            returnPositions: {},
          },
        ],
        interactables: [
          {
            id: 'street_to_groppi_door',
            location: 'street',
            kind: 'door',
            iconKey: 'building',
            position: { x: 2.0, z: 0.4 },
            interactionRadius: 2.0,
            supportedChannels: ['in_person'],
            action: {
              type: 'portal',
              targetLocation: 'groppi_garden',
            },
          },
        ],
      },
    ]);

    useGameStore.getState().setLocation('street');
    const ok = useGameStore
      .getState()
      .interactWith('street_to_groppi_door', { x: 2.0, z: 0.4 });
    expect(ok).toBe(true);
    expect(useGameStore.getState().location).toBe('groppi_garden');
    expect(useGameStore.getState().flags).toContain('visited_groppi');
  });
});
